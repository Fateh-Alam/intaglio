import type { PerformanceMode } from "../../types/editor";

export const PREVIEW_IDLE_MS = 280;

// Render interactive frames at viewport resolution. After input stops, run
// the grade at the cropped source resolution, then reduce the finished pixels.
// The working set includes several half-float surfaces and the source mip chain.
export function previewPixelBudget(mode: PerformanceMode): number {
  return mode === "draft" ? 0 : (mode === "quality" ? 12 : 8) * 1024 * 1024;
}

type Size = { width: number; height: number };

export function settledPreviewSize(
  crop: Size, fit: Size, mode: PerformanceMode, maxDimension: number, touch: boolean,
): Size | null {
  const budget = Math.min(previewPixelBudget(mode), touch ? 2 * 1024 * 1024 : Infinity);
  if (!budget || !crop.width || !crop.height) return null;
  const scale = Math.min(1, maxDimension / Math.max(crop.width, crop.height),
    Math.sqrt(budget / (crop.width * crop.height)));
  const width = Math.floor(crop.width * scale);
  const height = Math.floor(crop.height * scale);
  if (width < fit.width || height < fit.height || (width === fit.width && height === fit.height)) return null;
  return { width, height };
}
