import { describe, expect, it } from "vitest";
import { frameSettings, hasAnimatedEffects, videoSize } from "../../app/editor/render/videoExport";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";
import { createEffect } from "../../app/editor/effects/settings";
import type { EditorSettings } from "../../app/types/editor";

const withEffects = (...layers: ReturnType<typeof createEffect>[]): EditorSettings => ({ ...DEFAULT_SETTINGS, creativeEffects: layers });

describe("video export", () => {
  it("only animates phase controls marked for playback", () => {
    expect(hasAnimatedEffects(withEffects(createEffect("ripple")))).toBe(true);
    expect(hasAnimatedEffects(withEffects({ ...createEffect("ripple"), enabled: false }))).toBe(false);
    expect(hasAnimatedEffects(withEffects({ ...createEffect("ripple"), opacity: 0 }))).toBe(false);
    expect(hasAnimatedEffects(withEffects(createEffect("color-overlay")))).toBe(false);
    expect(hasAnimatedEffects(withEffects(createEffect("black-white"), createEffect("noir")))).toBe(false);
    expect(hasAnimatedEffects(withEffects(createEffect("retrolux")))).toBe(true);
  });

  it("keeps one forward cycle for intrinsically periodic effects", () => {
    const settings = withEffects({ ...createEffect("ripple"), phase: 0.25 }, createEffect("color-overlay"));
    expect(frameSettings(settings, 0).creativeEffects[0].phase).toBeCloseTo(0.25);
    expect(frameSettings(settings, 0.5).creativeEffects[0].phase).toBeCloseTo(0.75);
    expect(frameSettings(settings, 0.9).creativeEffects[0].phase).toBeCloseTo(0.15);
    // Still layers keep their phase.
    expect(frameSettings(settings, 0.5).creativeEffects[1].phase).toBe(settings.creativeEffects[1].phase);
  });

  it("smoothly returns non-periodic effects to the saved frame", () => {
    const settings = withEffects({ ...createEffect("molten-metal"), phase: 0.2 }, { ...createEffect("film-dust"), phase: 1 });
    const phase = (time: number, layer = 0) => frameSettings(settings, time).creativeEffects[layer].phase;
    expect(phase(0)).toBe(0.2);
    expect(phase(0.5)).toBe(1);
    expect(phase(0.25)).toBeCloseTo(phase(0.75));
    expect(phase(71 / 72)).toBeCloseTo(0.2);
    expect(phase(1)).toBe(0.2);
    expect(phase(0, 1)).toBe(1);
    expect(phase(0.5, 1)).toBe(0);
    expect(phase(1, 1)).toBe(1);
    expect(frameSettings(settings, 71 / 72, true).creativeEffects.map((effect) => effect.phase)).toEqual([0.2, 1]);
  });

  it("sizes video to even dimensions without upscaling", () => {
    const full = { x: 0, y: 0, width: 1, height: 1 };
    expect(videoSize(2000, 2500, full, 1080)).toEqual({ width: 1080, height: 1350 });
    expect(videoSize(1001, 667, full, 2160)).toEqual({ width: 1000, height: 666 });
  });
});
