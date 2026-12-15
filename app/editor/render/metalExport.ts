import type { Texture } from "three";
import type { ExportOptions } from "./ExportEngine";
import type { EditorSettings } from "../../types/editor";
import { exposurePixels, getRamps, packLut, previewSettings } from "./nativeViewport";
import { nativeGradePath } from "./nativeGrade";
import { glyphAtlasPixels } from "./creative/glyphAtlas";
import { ensureOverlayFonts, hasVisibleOverlays, overlayAspect, renderOverlays } from "./overlayCompositor";
import { encodeCanvasWasm } from "./wasmCodecs";
import { originals } from "./sourceTexture";

export type OutputProfile = "srgb" | "p3" | "pq";

async function drawTitles(options: ExportOptions, width: number, height: number, aspect: number) {
  const layers = options.overlays;
  if (!layers || !hasVisibleOverlays(layers)) return null;
  await ensureOverlayFonts(layers);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No overlay surface.");
    renderOverlays(ctx, width, height, layers, aspect);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Unable to render text."))), "image/png"),
    );
  } finally {
    canvas.width = canvas.height = 1;
  }
}

// One transfer at a time bounds peak memory even when the batch queue has
// multiple readers. Each job captures its own source, LUT, layer assets and grade.
let queue: Promise<unknown> = Promise.resolve();
export function metalExport(
  texture: Texture,
  settings: EditorSettings,
  options: ExportOptions,
  width: number,
  height: number,
) {
  const original = originals.get(texture);
  if (!original) throw new Error("No native source for this texture.");
  const job = {
    settings: previewSettings(settings, nativeGradePath(options.gradeGraph)),
    cube: settings.lutTexture ? packLut(settings.lutTexture) : null,
    atlases: getRamps(settings).map((ramp) => ({ ramp, pixels: Array.from(glyphAtlasPixels(ramp)) })),
    size: [width, height],
    sourceSize: [original.width, original.height],
    linear: !!original.raw,
    format: options.format,
    quality: Math.round((options.quality ?? 0.92) * 100),
    profile: options.profile ?? "srgb",
  };
  const aspect = overlayAspect(original, settings.crop);
  const other = exposurePixels(settings);
  const { signal } = options;
  const run = async () => {
    signal?.throwIfAborted();
    const { invoke } = await import("@tauri-apps/api/core");
    const id = crypto.getRandomValues(new Uint32Array(1))[0] || 1;
    const cancel = () => {
      void invoke("metal_cancel", { id }).catch(() => {});
    };
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      const source = original.raw
        ? new Uint8Array(original.raw.buffer, original.raw.byteOffset, original.raw.byteLength)
        : await fetch(original.url!, { signal }).then((r) => {
            if (!r.ok) throw new Error("Source unavailable.");
            return r.blob();
          });
      const overlay = await drawTitles(options, width, height, aspect);
      const parts = [source, other, overlay];
      let offset = 0;
      const lengths = parts.map((p) => (p instanceof Blob ? p.size : (p?.byteLength ?? 0)));
      for (const [k, part] of parts.entries()) {
        if (!part) continue;
        const chunk = 8 * 1024 * 1024;
        for (let start = 0; start < lengths[k]; start += chunk) {
          signal?.throwIfAborted();
          const data =
            part instanceof Blob
              ? new Uint8Array(await part.slice(start, start + chunk).arrayBuffer())
              : part.subarray(start, start + chunk);
          const packet = new Uint8Array(8 + data.length);
          const view = new DataView(packet.buffer);
          view.setUint32(0, id, true);
          view.setUint32(4, offset, true);
          packet.set(data, 8);
          await invoke("metal_append", packet);
          offset += data.length;
        }
      }
      signal?.throwIfAborted();
      const result = await invoke<ArrayBuffer>("metal_finish", { id, job: { ...job, lengths } });
      signal?.throwIfAborted();
      if (job.format !== "image/webp") return new Blob([result], { type: job.format });
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      try {
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("WebP surface unavailable.");
        ctx.putImageData(new ImageData(new Uint8ClampedArray(result), width, height), 0, 0);
        return await encodeCanvasWasm(canvas, job.format, options.quality ?? 0.92);
      } finally {
        canvas.width = canvas.height = 1;
      }
    } catch (e) {
      cancel();
      throw e;
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
  };
  const next = queue.then(run);
  queue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}
