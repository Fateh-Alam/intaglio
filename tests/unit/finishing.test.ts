import { describe, it, expect } from "vitest";
import { cpuBins, COUNTS } from "../../app/editor/render/scopeBins";
import { connectedObject, encodeMap, mapCoverage, selectionPixels, type Selection } from "../../app/lib/selection";
import { supportsWebDevelop } from "../../app/editor/render/webDevelop";
import { DEFAULT_SETTINGS, hydrateEditorSettings, serializeEditorSettings } from "../../app/editor/pageTypes";
import { rotateMasks } from "../../app/lib/maskGeometry";
import type { BrushMaskLayer } from "../../app/types/editor";

const selection: Selection = {
  kind: "depth",
  low: 0.5,
  high: 1,
  falloff: 0.1,
  angle: 0,
  invert: false,
  width: 2,
  height: 1,
  data: encodeMap(new Uint8Array([0, 255])),
};

describe("local selection", () => {
  it("rejects the same colour beyond an edge and supports subtractive seeds", () => {
    const image = {
      width: 5,
      height: 1,
      data: new Uint8ClampedArray([
        34, 48, 65, 255, 36, 48, 65, 255, 90, 140, 210, 255, 34, 48, 65, 255, 34, 48, 65, 255,
      ]),
    };
    const seed = { x: 0.05, y: 0.5, remove: false };
    expect([...connectedObject(image, [seed], 12)]).toEqual([255, 255, 0, 0, 0]);
    expect([...connectedObject(image, [seed, { ...seed, remove: true }], 12)]).toEqual([0, 0, 0, 0, 0]);
  });
  it("feathers either side of the distance interval, preserving invert", () => {
    expect(mapCoverage(0, selection)).toBe(0);
    expect(mapCoverage(255, selection)).toBe(1);
    expect(mapCoverage(0.45 * 255, selection)).toBeCloseTo(0.5);
    expect(mapCoverage(0, { ...selection, invert: true })).toBe(1);
  });
  it("round trips the depth image and rotates the initial coverage with the brush", () => {
    const mask: BrushMaskLayer = {
      id: "a",
      name: "Depth",
      type: "brush",
      blendMode: "ADD",
      opacity: 1,
      params: { selection, strokes: [] },
    };
    const saved = serializeEditorSettings({ ...DEFAULT_SETTINGS, masks: [mask] });
    const restored = hydrateEditorSettings(JSON.parse(JSON.stringify(saved)));
    const updated = rotateMasks(restored.masks, 180, 2)[0] as BrushMaskLayer;
    expect(updated.params.selection?.data).toBe(selection.data);
    const bytes = selectionPixels(updated.params.selection!, 2, 1);
    expect([bytes[3], bytes[7]]).toEqual([255, 0]);
  });
});

it("separates white, per-channel clipping, transparency and zero", () => {
  const bins = cpuBins({
    pixels: new Uint8Array([255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 0]),
    width: 4,
    height: 1,
  });
  expect([...bins.slice(COUNTS)]).toEqual([3, 2, 1, 1]);
});
it("the browser shortcut never drops another enabled edit", () => {
  const settings = { ...DEFAULT_SETTINGS, sharpness: 0.5 };
  expect(supportsWebDevelop(settings)).toBe(true);
  expect(supportsWebDevelop({ ...settings, brightness: 0.2 })).toBe(true);
  expect(supportsWebDevelop({ ...settings, rotate: 1 })).toBe(true);
  expect(supportsWebDevelop({ ...settings, bloom: 1 })).toBe(true);
  expect(
    supportsWebDevelop({ ...settings, secondExposure: {} as NonNullable<typeof settings.secondExposure> }),
  ).toBe(false);
});
