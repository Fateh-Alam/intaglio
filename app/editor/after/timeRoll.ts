import { usesTouchControls } from "../../lib/platform";
import { proofIssue, type ProofSource } from "../components/proofRenderer";
import { ExportEngine } from "../render/ExportEngine";
import { loadExportSource } from "../render/sourceTexture";
import { ensureOverlayFonts, hasVisibleOverlays, overlayAspect, renderOverlays } from "../render/overlayCompositor";
import { makePaintCanvas, paintStroke, printSize, registerFrame, type PaintFrame, type Stroke } from "./timePaint";

type Dimensions = { width: number; height: number };
export type RollSource = ProofSource & { imageInfo: Dimensions; current: number; frames: PaintFrame[] };

/** A single decoder and a single serial render queue per open photograph.
 * Never keep full-size renders of the history (up to 500 steps) in memory. */
export class TimeRoll {
  readonly preview: Dimensions;
  readonly print: Dimensions;
  private engine = new ExportEngine();
  private texture?: ReturnType<typeof loadExportSource>;
  private jobs = Promise.resolve();
  private controller = new AbortController();
  private samples = new Map<number, ImageBitmap>();
  private thumbs = new Map<number, ImageBitmap>();

  constructor(readonly roll: RollSource) {
    const touch = usesTouchControls();
    this.preview = printSize(roll.imageInfo, roll.settings, touch ? 960 : 1400);
    this.print = printSize(roll.imageInfo, roll.settings, touch ? 2048 : 4096);
  }

  get closed() { return this.controller.signal.aborted; }

  private async develop(index: number, size: Dimensions, historical: boolean) {
    const { signal } = this.controller;
    const { imageSrc, imageInfo, rawSource, gradeGraph, settings, frames, textOverlay, watermark } = this.roll;
    const frame = frames[index];
    const treatment = historical ? frame.settings : registerFrame(frame.settings, settings);
    const issue = proofIssue({ ...this.roll, settings: treatment }, "looks");
    if (!imageSrc || issue) throw new Error(issue ?? "Open a photograph first.");
    this.texture ??= loadExportSource(imageSrc, rawSource, imageInfo);
    const texture = await this.texture;
    signal.throwIfAborted();
    const blob = await this.engine.exportImage(texture, treatment, {
      ...size, signal, gradeGraph, format: "image/png",
      overlays: historical ? frame.overlays ?? { text: textOverlay, watermark } : undefined,
    });
    signal.throwIfAborted();
    const bitmap = await createImageBitmap(blob);
    if (signal.aborted) bitmap.close();
    signal.throwIfAborted();
    return bitmap;
  }

  // Skip pending frames the pointer already moved past. A soft failure in
  // one history step (e.g. a missing linked photo) can't block future steps.
  private queue<T>(work: () => Promise<T>) {
    const result = this.jobs.then(() => {
      this.controller.signal.throwIfAborted();
      return work();
    });
    this.jobs = result.then(() => {}, () => {});
    return result;
  }

  sample(index: number, historical: boolean, stop: AbortSignal) {
    return this.queue(async () => {
      stop.throwIfAborted();
      const cache = historical ? this.thumbs : this.samples;
      const cached = cache.get(index);
      if (cached) {
        cache.delete(index);
        cache.set(index, cached);
        return cached;
      }
      const size = historical ? printSize(this.roll.imageInfo, this.roll.frames[index].settings, 520) : this.preview;
      const image = await this.develop(index, size, historical);
      cache.set(index, image);
      if (cache.size > (historical ? 14 : 4)) {
        const first = cache.keys().next().value!;
        cache.get(first)!.close();
        cache.delete(first);
      }
      return image;
    });
  }

  async lettering(ctx: CanvasRenderingContext2D) {
    const { textOverlay: text, watermark, imageInfo, settings } = this.roll;
    const overlay = { text, watermark };
    if (!hasVisibleOverlays(overlay)) return;
    await ensureOverlayFonts(overlay);
    this.controller.signal.throwIfAborted();
    renderOverlays(ctx, ctx.canvas.width, ctx.canvas.height, overlay, overlayAspect(imageInfo, settings.crop));
  }

  async compose(strokes: Stroke[], size: Dimensions, layerOnly = false) {
    // Replay normalized strokes against new photo renders. The transparent
    // layer alone can then be stored in a project as a movable exposure.
    const paint = makePaintCanvas(size);
    let image: ImageBitmap | undefined;
    let last = -1;
    try {
      for (const stroke of strokes) {
        if (stroke.source !== -1 && stroke.source !== last) {
          image?.close();
          image = await this.queue(() => this.develop(stroke.source, size, false));
          last = stroke.source;
        }
        paintStroke(paint, stroke, stroke.source === -1 ? undefined : image);
      }
      if (!layerOnly) {
        image?.close();
        image = await this.queue(() => this.develop(this.roll.current, size, false));
        paint.globalCompositeOperation = "destination-over";
        paint.drawImage(image, 0, 0);
        paint.globalCompositeOperation = "source-over";
        await this.lettering(paint);
      }
      return paint.canvas;
    } finally {
      image?.close();
    }
  }

  dispose() {
    this.controller.abort();
    void this.jobs.then(() => {
      this.engine.dispose();
      void this.texture?.then(texture => texture.dispose(), () => {});
      for (const cache of [this.samples, this.thumbs]) {
        cache.forEach(image => image.close());
        cache.clear();
      }
    });
  }
}
