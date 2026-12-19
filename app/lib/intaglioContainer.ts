import { decoderInput } from "./decoderInput";
import { strToU8 } from "fflate";
import {
  INTAGLIO_APP_ID,
  INTAGLIO_FORMAT_VERSION,
  MAX_CONTAINER_BYTES,
  MAX_CONTAINER_ENTRIES,
  SUPPORTED_CONTAINER_APP_IDS,
  type AssetReference,
  type IntaglioContainerManifest,
  type IntaglioDocumentV2,
  type RuntimeAssetStore,
} from "../types/document";
import { sha256Hex } from "./crypto";
import { sourceHash } from "./intaglioDocument";
import { validatePhotoTools } from "./photoSessions";
import { validateGradeGraph } from "./gradeGraph";
import { isDesktopApp, saveFile } from "./platform";
import {
  createStreamingZip, IntaglioContainerError, MAX_CHECKSUM_BYTES, MAX_MANIFEST_BYTES,
  readZipDirectory, readZipEntry, releaseContainerOutput, safePath, type StreamEntry,
} from "./intaglioContainerZip";
export { IntaglioContainerError, releaseContainerOutput };

const SUPPORTED_CAPABILITIES = new Set(["grade-graph-v2", "embedded-assets", "linear-srgb", "photo-tools-v1"]);
const ASSET_PREFIX: Record<AssetReference["kind"], string> = {
  source: "assets/source/",
  lut: "assets/luts/",
  font: "assets/fonts/",
  preview: "previews/",
  comparison: "assets/comparisons/",
  exposure: "assets/exposures/",
  "photo-tool": "assets/photo-tools/",
};

function validatePortableJson(value: unknown, path = "document"): void {
  if (typeof value === "string") {
    if (/^(blob:|file:)/i.test(value) || /^\/(?:Users|home|private|var|tmp)\//.test(value) || /^[A-Za-z]:\\/.test(value)) {
      throw new IntaglioContainerError("runtime-reference", `Portable data contains a local runtime reference at ${path}.`);
    }
    return;
  }
  if (value === null || typeof value === "number" || typeof value === "boolean") return;
  if (Array.isArray(value)) { value.forEach((item, index) => validatePortableJson(item, `${path}[${index}]`)); return; }
  if (typeof value !== "object") throw new IntaglioContainerError("document-json", `Portable data at ${path} is not JSON-safe.`);
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    if (/(?:texture|objectUrl|filesystemPath|cacheKey|gpuTarget|renderTarget)/i.test(key)) {
      throw new IntaglioContainerError("runtime-key", `Portable data contains forbidden runtime key ${path}.${key}.`);
    }
    validatePortableJson(child, `${path}.${key}`);
  }
}

function validateAssetReference(asset: AssetReference): void {
  if (!Object.hasOwn(ASSET_PREFIX, asset.kind)) throw new IntaglioContainerError("asset-kind", `Unknown asset kind ${String(asset.kind)}.`);
  if (!/^[a-f0-9]{64}$/.test(asset.sha256) || !asset.id || !asset.mimeType || !Number.isSafeInteger(asset.byteLength) || asset.byteLength < 0 || asset.byteLength > MAX_CONTAINER_BYTES) {
    throw new IntaglioContainerError("asset-reference", `Asset ${asset.id || "(unnamed)"} has invalid identity, MIME type, hash, or size.`);
  }
  if (!safePath(asset.path) || !asset.path.startsWith(ASSET_PREFIX[asset.kind]) || !asset.path.includes(asset.sha256)) {
    throw new IntaglioContainerError("asset-path", `Asset ${asset.id} does not use its canonical hash-addressed ${asset.kind} path.`);
  }
  if (asset.kind === "lut" && !asset.path.endsWith(".cube")) throw new IntaglioContainerError("asset-path", `LUT asset ${asset.id} must preserve .cube bytes.`);
  if (asset.kind === "comparison" && !/\.webp$/i.test(asset.path)) throw new IntaglioContainerError("asset-path", `Comparison asset ${asset.id} must be WebP.`);
  if (asset.lutMetadata && (asset.kind !== "lut" || !Number.isInteger(asset.lutMetadata.size) || asset.lutMetadata.size < 2 || asset.lutMetadata.domainMax.some((value, index) => value <= asset.lutMetadata!.domainMin[index]))) {
    throw new IntaglioContainerError("lut-metadata", `LUT metadata for ${asset.id} is invalid.`);
  }
}

function assetBlob(asset: AssetReference, runtime: RuntimeAssetStore): Blob | null {
  if (asset.kind === "source") return runtime.sourceFile;
  if (asset.kind === "lut") return runtime.lutFiles.get(asset.id) ?? null;
  if (asset.kind === "font") return runtime.fontFiles.get(asset.id) ?? null;
  if (asset.kind === "photo-tool") return runtime.photoFiles?.get(asset.id) ?? null;
  if (asset.kind === "exposure") return runtime.exposureFiles?.get(asset.id) ?? null;
  return runtime.comparisonFiles.get(asset.id) ?? null;
}

const OPFS_ARCHIVE_THRESHOLD_BYTES = 64 * 1024 * 1024;

export interface ContainerStoragePreflight {
  requiredBytes: number;
  availableBytes: number | null;
  usesOpfs: boolean;
}

export function assertContainerStorageCapacity(requiredBytes: number, availableBytes: number | null): void {
  if (availableBytes !== null && availableBytes < requiredBytes) {
    throw new IntaglioContainerError("insufficient-storage", `This portable save needs about ${formatBytes(requiredBytes)}, but this browser session reports only ${formatBytes(availableBytes)} available. Free local storage, close Private Browsing, or save a recipe without the photograph.`);
  }
}

export async function preflightContainerStorage(requiredBytes: number): Promise<ContainerStoragePreflight> {
  // A desktop project can use a composite Blob backed by the existing input
  // files. The native bridge stages the save on the destination volume.
  if (isDesktopApp()) return { requiredBytes, availableBytes: null, usesOpfs: false };
  const storage = typeof navigator !== "undefined" ? navigator.storage : undefined;
  let availableBytes: number | null = null;
  if (storage?.estimate) {
    try {
      const estimate = await storage.estimate();
      availableBytes = typeof estimate.quota === "number" ? Math.max(0, estimate.quota - (estimate.usage ?? 0)) : null;
    } catch {
      availableBytes = null;
    }
  }
  // WebKit may expose a directory but no writable file stream. In that case
  // Downloads can still consume a Blob composed from the original File ranges.
  // Only OPFS staging needs origin quota. Never mask a genuine quota failure.
  let usesOpfs = false;
  if (storage && typeof storage.getDirectory === "function" &&
      typeof FileSystemFileHandle !== "undefined" && typeof FileSystemFileHandle.prototype.createWritable === "function") {
    try {
      await storage.getDirectory();
      usesOpfs = true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "QuotaExceededError")
        throw new IntaglioContainerError("insufficient-storage", "Free local storage before saving this project.");
    }
  }
  if (usesOpfs && requiredBytes >= OPFS_ARCHIVE_THRESHOLD_BYTES) assertContainerStorageCapacity(requiredBytes, availableBytes);
  if (!usesOpfs && requiredBytes >= OPFS_ARCHIVE_THRESHOLD_BYTES && typeof window !== "undefined" && !window.isSecureContext)
    throw new IntaglioContainerError("storage-unavailable", "Use a secure browser session to save large projects.");
  return { requiredBytes, availableBytes, usesOpfs };
}

const formatBytes = (bytes: number): string => bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : bytes >= 1024 ** 2 ? `${Math.ceil(bytes / 1024 ** 2)} MB` : `${Math.ceil(bytes / 1024)} KB`;

export async function createIntaglioContainer(kind: "recipe" | "project", document: IntaglioDocumentV2, runtime: RuntimeAssetStore, thumbnail?: Blob): Promise<Blob> {
  const graphResult = validateGradeGraph(document.graph);
  if (!graphResult.valid) throw new IntaglioContainerError("invalid-graph", graphResult.issues.map((issue) => issue.message).join(" "));
  validatePortableJson(document);
  if (kind === "project") validatePhotoTools(document);
  const includedAssets = document.assets.filter((asset) => kind === "project" || asset.kind === "lut" || asset.kind === "font");
  // A save must meet the same identity rules as a reopen before it can
  // replace a previously valid document.
  const sources = includedAssets.filter(asset => asset.kind === "source");
  if (kind === "project" && (sources.length !== 1 || document.source?.id !== sources[0].id || document.source.sha256 !== sources[0].sha256))
    throw new IntaglioContainerError("project-source", "A project needs its original photograph.");
  if (new Set(includedAssets.map(asset => asset.path)).size !== includedAssets.length ||
      new Set(includedAssets.map(asset => asset.id)).size !== includedAssets.length)
    throw new IntaglioContainerError("asset-table", "The project contains duplicate asset paths or IDs.");
  if (includedAssets.length + (thumbnail ? 3 : 2) > MAX_CONTAINER_ENTRIES) throw new IntaglioContainerError("entry-limit", "The container has too many entries.");
  const estimatedBytes = includedAssets.reduce((total, asset) => total + asset.byteLength, 0) + (thumbnail?.size ?? 0);
  if (estimatedBytes > MAX_CONTAINER_BYTES) throw new IntaglioContainerError("too-large", "The estimated packaged file exceeds Silvergrain's 1 GB public-beta limit.");
  const manifest: IntaglioContainerManifest = {
    appId: INTAGLIO_APP_ID,
    formatVersion: INTAGLIO_FORMAT_VERSION,
    kind,
    createdAt: new Date().toISOString(),
    document: {
      ...document,
      source: kind === "project" ? document.source : null,
      assets: includedAssets,
      history: kind === "project" ? document.history : [],
      historyIndex: kind === "project" ? document.historyIndex : 0,
      virtualCopies: kind === "project" ? document.virtualCopies : [],
      activeVirtualCopyId: kind === "project" ? document.activeVirtualCopyId : null,
    },
    assets: includedAssets,
    requiredCapabilities: ["grade-graph-v2", "embedded-assets", "linear-srgb"],
  };

  if (kind === "recipe") delete manifest.document.photoTools;
  if (manifest.document.photoTools) manifest.requiredCapabilities.push("photo-tools-v1");
  const manifestBytes = strToU8(JSON.stringify(manifest));
  if (manifestBytes.length > MAX_MANIFEST_BYTES) throw new IntaglioContainerError("metadata-size", "The project history and settings are too large to save. Reduce history or save a recipe.");
  const expanded = estimatedBytes + manifestBytes.length;
  if (expanded > MAX_CONTAINER_BYTES) throw new IntaglioContainerError("too-large", "The project exceeds Silvergrain's 1 GB limit.");
  const storage = await preflightContainerStorage(Math.min(MAX_CONTAINER_BYTES, Math.ceil(expanded * 1.05)));
  const entries: StreamEntry[] = [];
  const checksumLines: string[] = [];
  for (const asset of includedAssets) {
    validateAssetReference(asset);
    if (!safePath(asset.path)) throw new IntaglioContainerError("unsafe-path", `Unsafe asset path ${asset.path}.`);
    const blob = assetBlob(asset, runtime);
    if (!blob) throw new IntaglioContainerError("missing-asset", `Required ${asset.kind} asset ${asset.originalName ?? asset.id} is unavailable.`);
    if (blob.size !== asset.byteLength) throw new IntaglioContainerError("asset", `Asset ${asset.id} changed size after it was registered.`);
    const actualHash = await sourceHash(blob);
    if (actualHash !== asset.sha256) throw new IntaglioContainerError("checksum", `Asset ${asset.id} changed after it was registered.`);
    entries.push({ path: asset.path, source: blob, compress: asset.kind !== "source" && asset.kind !== "photo-tool" && blob.size < 4 * 1024 * 1024 });
    checksumLines.push(`${actualHash}  ${asset.path}`);
  }
  if (thumbnail) {
    entries.push({ path: "previews/thumbnail.webp", source: thumbnail, compress: false });
    checksumLines.push(`${await sha256Hex(thumbnail)}  previews/thumbnail.webp`);
  }
  entries.push({ path: "manifest.json", source: manifestBytes, compress: true });
  checksumLines.unshift(`${await sha256Hex(manifestBytes)}  manifest.json`);
  const checksumBytes = strToU8(`${checksumLines.join("\n")}\n`);
  if (checksumBytes.length > MAX_CHECKSUM_BYTES || expanded + checksumBytes.length > MAX_CONTAINER_BYTES)
    throw new IntaglioContainerError("too-large", "The project exceeds Silvergrain's archive limits.");
  entries.push({ path: "checksums.sha256", source: checksumBytes, compress: true });
  return createStreamingZip(entries, kind === "project" ? "application/x-intaglio-archive" : "application/x-intaglio-recipe", storage.usesOpfs && expanded >= OPFS_ARCHIVE_THRESHOLD_BYTES);
}

function parseChecksums(text: string): Map<string, string> {
  const checksums = new Map<string, string>();
  for (const line of text.trim().split(/\r?\n/)) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match || !safePath(match[2]) || checksums.has(match[2])) throw new IntaglioContainerError("checksums", "The checksum manifest is malformed.");
    checksums.set(match[2], match[1]);
  }
  return checksums;
}

export async function openIntaglioContainer(file: Blob): Promise<{ manifest: IntaglioContainerManifest; runtime: RuntimeAssetStore }> {
  const index = await readZipDirectory(file);
  const paths = [...index.keys()];
  const manifestEntry = index.get("manifest.json");
  const checksumEntry = index.get("checksums.sha256");
  if (!manifestEntry || !checksumEntry) throw new IntaglioContainerError("manifest", "The container is missing its manifest or checksums.");
  const checksums = parseChecksums(await (await readZipEntry(file, checksumEntry)).text());
  const contentPaths = paths.filter((path) => path !== "checksums.sha256");
  if (checksums.size !== contentPaths.length || contentPaths.some((path) => !checksums.has(path))) throw new IntaglioContainerError("checksums", "Every container entry must be covered exactly once by checksums.sha256.");
  async function verifiedEntry(path: string, mime?: string): Promise<Blob> {
    const entry = index.get(path);
    if (!entry) throw new IntaglioContainerError("asset", `Missing entry ${path}.`);
    const blob = await readZipEntry(file, entry, mime);
    if (await sourceHash(blob) !== checksums.get(path)) throw new IntaglioContainerError("checksum", `Checksum validation failed for ${path}.`);
    return blob;
  }
  const manifestBlob = await verifiedEntry("manifest.json");
  let manifest: IntaglioContainerManifest;
  try { manifest = JSON.parse(await manifestBlob.text()) as IntaglioContainerManifest; }
  catch { throw new IntaglioContainerError("manifest-json", "The Silvergrain manifest is not valid JSON."); }
  if (!manifest || !SUPPORTED_CONTAINER_APP_IDS.has(manifest.appId) || manifest.formatVersion !== INTAGLIO_FORMAT_VERSION || !["recipe", "project"].includes(manifest.kind)) throw new IntaglioContainerError("unsupported-version", "Only Silvergrain V2 packaged files are supported.");
  if (!Array.isArray(manifest.requiredCapabilities)) throw new IntaglioContainerError("unsupported-capability", "The required capabilities are missing.");
  const unsupportedCapability = manifest.requiredCapabilities.find((capability) => !SUPPORTED_CAPABILITIES.has(capability));
  if (unsupportedCapability) throw new IntaglioContainerError("unsupported-capability", `This file requires an unsupported capability${unsupportedCapability ? `: ${unsupportedCapability}` : ""}.`);
  if (!Array.isArray(manifest.assets) || manifest.document?.schemaVersion !== 2 || !validateGradeGraph(manifest.document.graph).valid) throw new IntaglioContainerError("document", "The packaged document or grade graph is invalid.");
  validatePortableJson(manifest.document);
  if (JSON.stringify(manifest.assets) !== JSON.stringify(manifest.document.assets)) throw new IntaglioContainerError("asset-table", "The manifest asset tables disagree.");
  const assetPaths = new Set<string>();
  const assetIds = new Set<string>();
  for (const asset of manifest.assets) {
    validateAssetReference(asset);
    if (assetPaths.has(asset.path) || assetIds.has(asset.id) || asset.path === "manifest.json" || asset.path === "checksums.sha256") throw new IntaglioContainerError("asset-table", "The manifest contains duplicate or reserved asset entries.");
    assetPaths.add(asset.path); assetIds.add(asset.id);
  }
  const permittedPaths = new Set(["manifest.json", "checksums.sha256", "previews/thumbnail.webp", ...assetPaths]);
  if (paths.some((path) => !permittedPaths.has(path))) throw new IntaglioContainerError("unknown-entry", "The container includes files that are not declared by its manifest.");
  if (manifest.kind === "recipe" && (manifest.document.source || manifest.document.photoTools || manifest.assets.some((asset) => (asset.kind === "source" || asset.kind === "exposure" || asset.kind === "photo-tool")))) throw new IntaglioContainerError("recipe-source", "A portable recipe may not contain a photograph.");
  const sourceAssets = manifest.assets.filter((asset) => asset.kind === "source");
  if (manifest.kind === "project" && (sourceAssets.length !== 1 || !manifest.document.source || manifest.document.source.id !== sourceAssets[0].id)) throw new IntaglioContainerError("project-source", "A project must declare exactly one matching original source asset.");

  if (manifest.document.photoTools && (!manifest.requiredCapabilities.includes("photo-tools-v1") ||
      manifest.document.source?.sha256 !== sourceAssets[0]?.sha256))
    throw new IntaglioContainerError("photo-tools", "Photo tools do not match the project source.");
  validatePhotoTools(manifest.document);
  if (index.has("previews/thumbnail.webp")) await verifiedEntry("previews/thumbnail.webp");
  const runtime: RuntimeAssetStore = { photoFiles: new Map(), sourceFile: null, sourceUrl: null, lutFiles: new Map(), fontFiles: new Map(), comparisonFiles: new Map(), exposureFiles: new Map() };
  for (const asset of manifest.assets) {
    if (index.get(asset.path)?.size !== asset.byteLength) throw new IntaglioContainerError("asset", `Asset ${asset.id} is missing or has the wrong length.`);
    if (checksums.get(asset.path) !== asset.sha256) throw new IntaglioContainerError("checksum", "The project asset hash disagrees with its checksum.");
    const blob = await verifiedEntry(asset.path, asset.mimeType);
    if (asset.kind === "source") runtime.sourceFile = blob;
    else if (asset.kind === "lut") runtime.lutFiles.set(asset.id, blob);
    else if (asset.kind === "font") runtime.fontFiles.set(asset.id, blob);
    else if (asset.kind === "photo-tool") runtime.photoFiles!.set(asset.id, blob);
    else if (asset.kind === "exposure") runtime.exposureFiles!.set(asset.id, blob);
    else runtime.comparisonFiles.set(asset.id, blob);
  }
  if (runtime.sourceFile) runtime.sourceUrl = URL.createObjectURL(await decoderInput(runtime.sourceFile));
  return { manifest, runtime };
}

/** Saves a project or recipe archive. Resolves `false` if the user cancels. */
export async function triggerContainerDownload(blob: Blob, filename: string): Promise<boolean> {
  try {
    return await saveFile(blob, filename);
  } finally {
    // The browser reads the blob URL lazily, so give the download time to start.
    setTimeout(() => void releaseContainerOutput(blob), isDesktopApp() ? 0 : 30_000);
  }
}
