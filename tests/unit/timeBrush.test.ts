import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";
import {
  activeStrokes, frameAt, frameWindow, paintFrames, printSize, registerFrame, type PaintStep,
} from "../../app/editor/after/timePaint";

describe("Time Brush", () => {
  const initial = { id: "first", timestamp: 1, action: "Import", settings: DEFAULT_SETTINGS };
  const adjusted = { ...DEFAULT_SETTINGS, contrast: .42, zoom: 1.3, rotate: 7, keystoneH: .05,
    crop: { x: .2, y: .1, width: .2, height: .6 } };

  it("offers separate practice looks without inventing undo steps", () => {
    const history = [initial];
    const frames = paintFrames(history, 0, DEFAULT_SETTINGS);
    expect(history).toEqual([initial]);
    expect(frames.map(f => f.index)).toEqual([0, null, null, null]);
    expect(frames[1].settings.saturation).toBe(-1);
    expect(frames[0].settings.saturation).toBe(0);
  });

  it("includes redo steps, and keeps live settings for the current position", () => {
    const history = [initial, { ...initial, id: "second", action: "Contrast", settings: adjusted }];
    const frames = paintFrames(history, 0, { ...DEFAULT_SETTINGS, brightness: .1 });
    expect(frames.map(f => f.index)).toEqual([0, 1]);
    expect(frames[0].settings.brightness).toBe(.1);
    expect(frames[1].settings).toBe(adjusted);
  });

  it("fits the brush source to today's framing, while retaining yesterday's color", () => {
    const registered = registerFrame(DEFAULT_SETTINGS, adjusted);
    expect(registered).toMatchObject({ zoom: 1.3, rotate: 7, keystoneH: .05, crop: adjusted.crop, contrast: 0 });
    expect(DEFAULT_SETTINGS.zoom).toBe(1);
  });

  it("allows every step in a long history and clamps at both ends of a captured drag", () => {
    const indices = Array.from({ length: 500 }, (_, selected) => frameWindow(500, selected));
    expect(indices.every((window, i) => window.includes(i) && window.length === 6)).toBe(true);
    expect(frameAt(indices[0], -.5)).toBe(0);
    expect(frameAt(indices[499], 2)).toBe(499);
    expect(frameAt(frameWindow(3, 0), .5)).toBe(1);
  });

  it("undoes clear and erase without losing the source of an earlier stroke", () => {
    const ink = { diameter: 16, points: [[.25, .75] as const], source: 0 };
    const erase = { ...ink, source: -1 };
    const steps: PaintStep[] = [ink, erase, "clear", ink];
    expect(activeStrokes(steps, 4)).toEqual([ink]);
    expect(activeStrokes(steps, 3)).toEqual([]);
    expect(activeStrokes(steps, 2)).toEqual([ink, erase]);
    expect(activeStrokes(steps, 1)).toEqual([ink]);
    expect(activeStrokes(steps, 0)).toEqual([]);
  });

  it("limits memory use after cropping and leaves small originals at native size", () => {
    expect(printSize({ width: 4000, height: 5000 }, DEFAULT_SETTINGS, 4096)).toEqual({ width: 3277, height: 4096 });
    expect(printSize({ width: 4000, height: 5000 }, adjusted, 4096)).toEqual({ width: 800, height: 3000 });
    expect(printSize({ width: 420, height: 280 }, DEFAULT_SETTINGS, 2048)).toEqual({ width: 420, height: 280 });
  });
});
