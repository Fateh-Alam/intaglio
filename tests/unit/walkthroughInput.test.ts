import { describe, expect, it } from "vitest";
import { filmFrameAfterScroll, filmScrollStep } from "../../app/editor/studio/walkthroughInput";

describe("walkthrough trackpad scrolling", () => {
  it.each([-1, 1] as const)("enters the walkthrough on the first %i scroll", (direction) => {
    expect(filmFrameAfterScroll(0, direction, 6)).toBe(1);
  });

  it("accumulates high-resolution deltas and advances only once during momentum", () => {
    const gesture = { distance: 0, lastAt: -Infinity, advanced: false };
    expect(filmScrollStep(gesture, 8, 0)).toBe(0);
    expect(filmScrollStep(gesture, 10, 16)).toBe(1);
    expect(filmScrollStep(gesture, 65, 32)).toBe(0);
    expect(filmScrollStep(gesture, -20, 235)).toBe(-1);
  });

  it("moves backward after the opening and stops at the last frame", () => {
    expect(filmFrameAfterScroll(1, -1, 6)).toBe(0);
    expect(filmFrameAfterScroll(4, 1, 6)).toBe(5);
    expect(filmFrameAfterScroll(6, 1, 6)).toBe(6);
  });
});
