import { describe, expect, it } from "vitest";
import { previewPixelBudget, settledPreviewSize } from "../../app/editor/render/previewResolution";

const fit = { width: 500, height: 625 };
const portrait = { width: 2000, height: 2500 };
const landscape = { width: 12000, height: 8000 };

describe("settled photo previews", () => {
  it("preserves the fast Draft path and skips redundant renders", () => {
    expect(settledPreviewSize(portrait, fit, "draft", 8192, false)).toBeNull();
    expect(settledPreviewSize(fit, fit, "quality", 8192, false)).toBeNull();
    expect(settledPreviewSize({ width: 0, height: 0 }, fit, "balanced", 8192, false)).toBeNull();
  });

  it("develops all pixels of a crop that fits the budget before fitting to the display", () => {
    expect(settledPreviewSize(portrait, fit, "balanced", 8192, false)).toEqual(portrait);
    expect(settledPreviewSize(portrait, fit, "quality", 1024, false)).toEqual({ width: 819, height: 1024 });
  });

  it("uses the same bounds as the native camera and respects mobile memory", () => {
    expect(settledPreviewSize(landscape, fit, "balanced", 8192, false)).toEqual({ width: 3547, height: 2364 });
    for (const mode of ["balanced", "quality"] as const) {
      for (const touch of [true, false]) {
        const size = settledPreviewSize(landscape, fit, mode, 8192, touch)!;
        const limit = touch ? 2 * 1024 * 1024 : previewPixelBudget(mode);
        expect(size.width * size.height).toBeLessThanOrEqual(limit);
        expect(size.width * size.height).toBeGreaterThan(limit * 0.998);
        expect(size.width / size.height).toBeCloseTo(1.5, 2);
      }
    }
  });

  it("never replaces a sharp zoomed tile with a smaller full image", () => {
    expect(settledPreviewSize(landscape, { width: 6000, height: 4000 }, "quality", 8192, false)).toBeNull();
    expect(settledPreviewSize(portrait, portrait, "balanced", 1024, false)).toBeNull();
  });
});
