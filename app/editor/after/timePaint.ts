import type { HistoryState } from "../../components/HistoryPanel";
import type { EditorSettings } from "../../types/editor";
import { cropSize } from "../../lib/cropGeometry";

export type Point = readonly [number, number];
export interface Stroke {
  // Source -1 lifts ink to expose the current photograph.
  source: number;
  points: Point[];
  diameter: number; // percentage of the shorter edge, independent of preview size
}
export type PaintStep = Stroke | "clear";

export function activeStrokes(steps: PaintStep[], count: number) {
  const applied = steps.slice(0, count);
  return applied.slice(applied.lastIndexOf("clear") + 1) as Stroke[];
}

/** Only offer practice looks on an untouched roll. Never add them to the undo stack. */
export function paintFrames(history: HistoryState[], current: number, settings: EditorSettings) {
  const frames = history.map((step, i) => ({
    label: step.action,
    settings: i === current ? settings : step.settings,
    index: i as number | null,
    overlays: step.overlays,
  }));
  if (frames.length === 1) {
    for (const [label, patch] of [
      ["Black & white", { saturation: -1, contrast: .14 }],
      ["Sunrise", { temperature: .52, tint: .14, vibrance: .25 }],
      ["Twilight", { temperature: -.55, brightness: -.21, tint: .1 }],
    ] as const) {
      frames.push({ label, settings: { ...settings, ...patch }, index: null, overlays: undefined });
    }
  }
  return frames;
}

export type PaintFrame = ReturnType<typeof paintFrames>[number];

export function frameWindow(count: number, selected: number) {
  const start = Math.max(0, Math.min(selected - 2, count - 6));
  return Array.from({ length: Math.min(count, 6) }, (_, i) => i + start);
}

export function frameAt(indices: number[], fraction: number) {
  return indices[Math.max(0, Math.min(indices.length - 1, Math.floor(fraction * indices.length)))];
}

// Scrub the actual earlier composition, but align it with the current photo
// for the brush. A crop, rotation or keystone change must not move the subject.
export function registerFrame(frame: EditorSettings, current: EditorSettings): EditorSettings {
  const { crop, rotate, zoom, keystoneH, keystoneV, lensDistortion, anamorphicDistortion } = current;
  return { ...frame, crop, rotate, zoom, keystoneH, keystoneV, lensDistortion, anamorphicDistortion };
}

export function printSize(info: { width: number; height: number }, settings: Pick<EditorSettings, "crop">, maxEdge: number) {
  const size = cropSize(info.width, info.height, settings.crop);
  const scale = Math.min(1, maxEdge / Math.max(size.width, size.height));
  return { width: Math.max(1, Math.round(size.width * scale)), height: Math.max(1, Math.round(size.height * scale)) };
}

export function makePaintCanvas({ width, height }: { width: number; height: number }) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This device can’t prepare another image. Close other photos and try again.");
  return ctx;
}

/** Feather the whole path instead of dabbing the same pixels for each
 * pointer event. This keeps the softness stable on a slow stroke, a fast
 * stroke, and when the same gesture is printed at another resolution. */
export function paintStroke(ctx: CanvasRenderingContext2D, stroke: Stroke, from?: ImageBitmap) {
  const { width, height } = ctx.canvas;
  const d = stroke.diameter * Math.min(width, height) / 100;
  const path = new Path2D();
  const [x, y] = stroke.points[0];
  path.moveTo(x * width, y * height);
  for (const point of stroke.points) path.lineTo(point[0] * width, point[1] * height);
  const ink = from ? ctx.createPattern(from, "no-repeat") : "#000";
  if (!ink || (!from && stroke.source !== -1)) throw new Error("The source frame is missing.");
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.globalCompositeOperation = from ? "source-over" : "destination-out";
  const n = Math.max(1, Math.min(20, Math.ceil(d * .16)));
  for (let i = n; i >= 1; i--) {
    ctx.globalAlpha = 1 / i;
    ctx.lineWidth = d * (1 - .28 * (n - i) / n);
    if (stroke.points.length > 1) ctx.stroke(path);
    else {
      ctx.beginPath();
      ctx.arc(x * width, y * height, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
