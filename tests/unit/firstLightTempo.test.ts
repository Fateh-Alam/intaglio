import { describe, expect, it } from "vitest";
import { frameSampler } from "../../app/editor/onboarding/tempo";

describe("First Light display pacing", () => {
  it.each([60, 120])("keeps evenly spaced samples with slightly early callbacks at %i Hz", hz => {
    const draw = frameSampler(false);
    const frames = Array.from({ length: hz * 6 }, (_, i) => i);
    const painted = frames.filter(i => draw(9325.91 + i * 1000 / hz + Math.sin(i) * .7));
    expect(painted).toEqual(frames.filter(i => i % (hz / 60) === 0));
  });

  it("discards missed slots without replaying stale frames", () => {
    const draw = frameSampler(false);
    expect([0, 4, 66.67, 67.4, 83.3].map(draw)).toEqual([true, false, true, false, true]);
    expect(frameSampler(false)(67.4)).toBe(true);
  });

  it("updates the still playback controls ten times per second", () => {
    const draw = frameSampler(true);
    expect(Array.from({ length: 120 }, (_, i) => i * 1000 / 120).filter(draw)).toHaveLength(10);
  });
});
