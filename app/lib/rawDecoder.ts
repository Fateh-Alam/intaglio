import { isDesktopApp } from "./platform";
import type { LibRawMetadata, LibRawSettings } from "libraw-wasm";
import { DEFAULT_RAW_DEVELOP_STATE, type RawDevelopState } from "../types/document";

export const RAW_EXTENSIONS = ["dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2"] as const;
export const STILL_FILE_ACCEPT = `image/jpeg,image/png,image/webp,${RAW_EXTENSIONS.map((extension) => `.${extension}`).join(",")}`;

export interface RawDecodeResult {
  preview: Blob;
  pixels16: Uint16Array;
  width: number;
  height: number;
  metadata: Record<string, string | number | null>;
  rawDevelop: RawDevelopState;
}

interface LibRawRuntime {
  open(bytes: BufferSource, settings?: LibRawSettings): Promise<void>;
  metadata(fullOutput?: boolean): Promise<LibRawMetadata | undefined>;
  imageData(): Promise<import("libraw-wasm").LibRawImageData | undefined>;
  dispose(): void;
}

export class RawDecodeError extends Error {
  constructor(public readonly code: "unsupported" | "corrupt" | "memory" | "cancelled", message: string) {
    super(message);
    this.name = "RawDecodeError";
  }
}

export const isRawFile = (file: Pick<File, "name" | "type">): boolean => {
  const extension = file.name.split(".").pop()?.toLowerCase();
  return RAW_EXTENSIONS.includes(extension as (typeof RAW_EXTENSIONS)[number]) || /^(image|application)\/(x-)?(adobe-dng|canon-cr2|canon-cr3|nikon-nef|sony-arw|fuji-raf|olympus-orf|panasonic-rw2)$/i.test(file.type);
};

const legacyVersion = "libraw-wasm-1.6.0";
const currentVersion = legacyVersion + "-wb2";
const legacySettings = (state: RawDevelopState) =>
  state.decoder?.name === "libraw" && state.decoder.version !== currentVersion;
const matrices = new WeakMap<File, number[][]>();

// Model a warm source as a Planckian radiator (Kang 2002), transitioning to
// the CIE daylight locus by 5000 K. Map white XYZ through the sensor's matrix,
// then invert each channel response to make that white neutral. See CAMERA_CHECKS.
function sensorBalance(temperature: number, tint: number, matrix?: number[][]): LibRawSettings["userMul"] {
  if (!matrix || matrix.length < 3 || matrix[3]?.some((v) => v !== 0)) return;
  const t = Math.max(2000, Math.min(20000, temperature)), u = 1000 / t;
  const x = t <= 4000
    ? -0.2661239 * u ** 3 - 0.2343589 * u ** 2 + 0.8776956 * u + 0.17991
    : -3.0258469 * u ** 3 + 2.1070379 * u ** 2 + 0.2226347 * u + 0.24039;
  const y = t <= 2222
    ? -1.1063814 * x ** 3 - 1.3481102 * x ** 2 + 2.18555832 * x - 0.20219683
    : t <= 4000
      ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867
      : 3.081758 * x ** 3 - 5.8733867 * x ** 2 + 3.75112997 * x - 0.37001483;
  const dx = t <= 7000
    ? -4.607 * u ** 3 + 2.9678 * u ** 2 + 0.09911 * u + 0.244063
    : -2.0064 * u ** 3 + 1.9018 * u ** 2 + 0.24748 * u + 0.23704;
  const dy = -3 * dx ** 2 + 2.87 * dx - 0.275;
  const blend = Math.max(0, Math.min(1, (t - 4000) / 1000));
  const wx = x + blend * (dx - x), wy = y + blend * (dy - y);
  const gains = matrix.slice(0, 3).map(([a, b, c]) => wy / (a * wx + b * wy + c * (1 - wx - wy)));
  if (!gains.every((g) => g > 0 && g <= 32)) return;
  const green = gains[1] * 2 ** (-tint / 150);
  return [gains[0], green, gains[2], green];
}

export const mapRawDevelopSettings = (state: RawDevelopState, matrix?: number[][]): LibRawSettings => ({
  outputBps: 16,
  outputColor: 1,
  outputTiff: false,
  noAutoBright: true,
  useCameraWb: state.whiteBalance !== "custom",
  useAutoWb: false,
  userMul: state.whiteBalance === "custom"
    ? sensorBalance(state.temperature, state.tint, legacySettings(state) ? undefined : matrix)
      ?? [state.temperature / 6500, 2 ** (-state.tint / 150), Math.max(0.1, 6500 / state.temperature), 2 ** (-state.tint / 150)]
    : null,
  expCorrec: state.exposureCompensation !== 0,
  expShift: 2 ** state.exposureCompensation,
  expPreser: state.highlightMode === "reconstruct" ? 1 : state.highlightMode === "blend" ? 0.5 : 0,
  highlight: state.highlightMode === "reconstruct" ? 5 : state.highlightMode === "blend" ? 2 : 0,
  userQual: state.demosaicQuality === "draft" ? 2 : state.demosaicQuality === "quality" ? 11 : 3,
  // The WASM binding checks key presence. Passing undefined explicitly sets
  // a zero override and lifts black levels on dark Canon CR2 frames.
  ...(state.blackLevel != null || legacySettings(state) ? { userBlack: state.blackLevel ?? undefined } : {}),
  ...(state.whiteLevel != null || legacySettings(state) ? { userSat: state.whiteLevel ?? undefined } : {}),
  userFlip: -1,
  gamm: [1, 1],
});

export function classifyRawDecodeError(error: unknown, aborted = false): RawDecodeError {
  if (aborted || (error instanceof Error && error.message === "LibRaw disposed")) return new RawDecodeError("cancelled", "RAW development was cancelled.");
  if (error instanceof RawDecodeError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (/memory|allocation|abort\(OOM\)/i.test(message)) return new RawDecodeError("memory", "There is not enough memory to develop this RAW. Close other tabs or use the draft demosaic setting.");
  if (/unsupported|decoder|format/i.test(message)) return new RawDecodeError("unsupported", "This camera or RAW compression is not supported by the bundled decoder.");
  return new RawDecodeError("corrupt", "The RAW could not be decoded. It may be corrupt or incomplete.");
}

// LibRaw's flip codes are zero-based bit flags. Store the original EXIF
// orientation as Apple RAW does. Both decoders already rotate the pixels.
export const libRawOrientation = (flip: number) => [1, 2, 4, 3, 5, 8, 6, 7][flip] ?? 1;

// LibRaw interprets the EXIF wall clock in local time. Do not stamp it UTC.
export function cameraDate(time: Date) {
  if (!(time instanceof Date) || !Number.isFinite(time.getTime()) || !time.getTime()) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return [time.getFullYear(), pad(time.getMonth() + 1), pad(time.getDate())].join(":")
    + " " + [time.getHours(), time.getMinutes(), time.getSeconds()].map(pad).join(":");
}

const metadataRecord = (metadata: LibRawMetadata): Record<string, string | number | null> => ({
  cameraMake: metadata.camera_make || null,
  cameraModel: metadata.camera_model || null,
  iso: Number.isFinite(metadata.iso_speed) ? metadata.iso_speed : null,
  shutterSeconds: Number.isFinite(metadata.shutter) ? metadata.shutter : null,
  aperture: Number.isFinite(metadata.aperture) ? metadata.aperture : null,
  focalLengthMm: Number.isFinite(metadata.focal_len) ? metadata.focal_len : null,
  capturedAt: cameraDate(metadata.timestamp),
});

let rawPreviewSrgb8: Uint8Array | undefined;

function buildRawPreviewSrgb8(): Uint8Array {
  const table = new Uint8Array(65536);
  for (let value = 0; value < table.length; value += 1) {
    const linear = value / 65535;
    const srgb = linear <= 0.0031308 ? linear * 12.92 : 1.055 * linear ** (1 / 2.4) - 0.055;
    table[value] = Math.round(Math.max(0, Math.min(1, srgb)) * 255);
  }
  return table;
}

const makePreview = async (pixels: Uint16Array, width: number, height: number): Promise<Blob> => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new RawDecodeError("memory", "The browser could not allocate a RAW display surface.");
  const image = context.createImageData(width, height);
  const srgb8 = (rawPreviewSrgb8 ??= buildRawPreviewSrgb8());
  for (let source = 0, target = 0; target < image.data.length; source += 3, target += 4) {
    image.data[target] = srgb8[pixels[source]];
    image.data[target + 1] = srgb8[pixels[source + 1]];
    image.data[target + 2] = srgb8[pixels[source + 2]];
    image.data[target + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new RawDecodeError("memory", "The RAW display proxy could not be encoded.")), "image/png"));
};

export async function decodeRawFile(
  file: File,
  state: RawDevelopState = DEFAULT_RAW_DEVELOP_STATE,
  signal?: AbortSignal,
  onProgress?: (progress: number, stage: string) => void,
): Promise<RawDecodeResult> {
  if (typeof window === "undefined") throw new RawDecodeError("unsupported", "RAW development is available only in the local browser worker.");
  // Keep existing LibRaw projects on their original development path.
  // Unsupported sensor controls and cameras retain the bundled worker.
  if (isDesktopApp() && navigator.platform.startsWith("Mac") && state.decoder?.name !== "libraw"
    && state.blackLevel === null && state.whiteLevel === null && state.demosaicQuality !== "quality") {
    try {
      signal?.throwIfAborted();
      onProgress?.(.1, "Opening original in Apple RAW");
      const {invoke}=await import("@tauri-apps/api/core");
      const packet=new Uint8Array(file.size+16);
      new Float32Array(packet.buffer,0,4).set([state.exposureCompensation,state.whiteBalance==="custom"?state.temperature:0,state.tint,(state.demosaicQuality==="draft"?1:0)+(state.highlightMode==="reconstruct"?2:state.highlightMode==="clip"?4:0)]);
      packet.set(new Uint8Array(await file.arrayBuffer()),16);
      signal?.throwIfAborted();
      onProgress?.(.35,"Developing on Metal");
      const data=await invoke<ArrayBuffer>("raw_develop",packet);
      signal?.throwIfAborted();
      const length=new DataView(data).getUint32(0,true);
      const {width,height,orientation,metadata,version,temperature,tint}=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,length)));
      const pixels16=new Uint16Array(data,4+length+(length%2));
      if (Math.max(width,height)<512 || pixels16.length!==width*height*3) throw new Error("Incomplete camera image.");
      onProgress?.(.85,"Preparing native preview");
      const preview=await makePreview(pixels16,width,height);
      signal?.throwIfAborted();
      onProgress?.(1,"RAW ready");
      return {preview,pixels16,width,height,metadata,rawDevelop:{...state,enabled:true,orientation,...(state.whiteBalance!=="custom"?{temperature,tint}:{}),decoder:{name:"apple-raw",version,cameraSupported:true}}};
    } catch(error) {
      if(signal?.aborted) throw classifyRawDecodeError(error,true);
      console.warn("Using the bundled LibRaw developer.",error);
    }
  }
  // Keep this an origin-qualified runtime URL. A root-relative import is
  // incorrectly treated as a server filesystem dependency by OpenNext's
  // final esbuild pass even though the decoder is a public browser asset.
  const moduleUrl = `${window.location.origin}/libraw/index.js`;
  const decoderModule = await import(/* webpackIgnore: true */ moduleUrl) as { default: new () => LibRawRuntime };
  const decoder = new decoderModule.default();
  const abort = () => decoder.dispose();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    if (signal?.aborted) throw new RawDecodeError("cancelled", "RAW development was cancelled.");
    onProgress?.(0.08, "Reading original RAW bytes");
    const bytes = await file.arrayBuffer();
    onProgress?.(0.2, "Opening supported-camera RAW");
    const matrix = matrices.get(file);
    const needMatrix = !matrix && state.whiteBalance === "custom" && !legacySettings(state);
    await decoder.open(bytes, mapRawDevelopSettings(state, matrix));
    onProgress?.(0.4, "Extracting camera metadata");
    const metadata = await decoder.metadata(needMatrix);
    const sensor = metadata?.color_data?.cam_xyz;
    if (needMatrix && sensor) {
      // Reopen with camera-calibrated multipliers before the first demosaic.
      // Subsequent changes on this File require only one open.
      matrices.set(file, sensor);
      signal?.throwIfAborted();
      await decoder.open(bytes.byteLength ? bytes : await file.arrayBuffer(), mapRawDevelopSettings(state, sensor));
    }
    onProgress?.(0.52, "Demosaicing 16-bit image");
    const image = await decoder.imageData();
    if (!metadata || !image || image.colors < 3) throw new RawDecodeError("unsupported", "This camera or RAW compression is not supported by the bundled decoder.");
    if (signal?.aborted) throw new RawDecodeError("cancelled", "RAW development was cancelled.");
    const pixels16 = image.data instanceof Uint16Array
      ? image.data
      : Uint16Array.from(image.data, (value) => value * 257);
    onProgress?.(0.82, "Creating display proxy");
    const preview = await makePreview(pixels16, image.width, image.height);
    const rawDevelop: RawDevelopState = {
      ...state,
      enabled: true,
      orientation: libRawOrientation(metadata.flip),
      decoder: { name: "libraw", version: legacySettings(state) ? state.decoder!.version : currentVersion, cameraSupported: true },
    };
    onProgress?.(1, "RAW ready");
    return { preview, pixels16, width: image.width, height: image.height, metadata: metadataRecord(metadata), rawDevelop };
  } catch (error) {
    throw classifyRawDecodeError(error, signal?.aborted);
  } finally {
    signal?.removeEventListener("abort", abort);
    decoder.dispose();
  }
}
