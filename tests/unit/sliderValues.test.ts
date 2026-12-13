import { describe, expect, it } from "vitest";
import {
  ANGLE, defaultDisplay, EV, formatSliderValue, parseSliderValue, PERCENT, sliderDrag, sliderNudge,
  type SliderDisplay,
} from "../../app/ui/sliderValues";
import { cropAngle, TRACK } from "../../app/editor/develop/tracks";
import { PROOF_PARAMETERS } from "../../app/editor/components/proofParameters";

describe("slider display and numeric entry", () => {
  const examples: [SliderDisplay, number, string][] = [
    [EV, 0, "0.00"], [EV, 0.08, "+0.08"], [EV, 0.005, "+0.005"], [EV, -0.005, "-0.005"],
    [EV, 0.0001, "+0.0001"], [EV, -0, "0.00"],
    [defaultDisplay(-1, 1), 0.001, "+0.1"], [defaultDisplay(0, 1), 0.0005, "0.05"],
    [defaultDisplay(0.5, 1.5), 1.001, "1.001"], [PERCENT, 1.255, "125.5%"],
    [cropAngle, -0.01, "-0.01°"], [{ ...ANGLE, scale: 360 }, 0.08, "28.8°"],
    [{ scale: 1000 }, 0.0245, "24.5"], [{ scale: 5000 }, 0.00005, "0.25"],
    [{ scale: 2500, suffix: " px" }, 0.036, "90 px"], [{ prefix: "ƒ/", minDigits: 1 }, 2, "ƒ/2.0"],
    [{ suffix: " K" }, 5200, "5200 K"],
  ];
  it.each(examples)("round trips %j for %s as %s", (display, value, text) => {
    expect(formatSliderValue(value, display)).toBe(text);
    expect(parseSliderValue(text, display)).toBeCloseTo(value, 10);
  });

  it("accepts a decimal comma, typographic minus and optional units without discarding junk", () => {
    expect(parseSliderValue(" −0,125 ev ", EV)).toBe(-0.125);
    expect(parseSliderValue("+.25", EV)).toBe(0.25);
    expect(parseSliderValue("125", PERCENT)).toBe(1.25);
    expect(parseSliderValue("125,5 %", PERCENT)).toBe(1.255);
    for (const malformed of ["", ".", "--2", "5e4", "0x40", "+", "1.2.3", "5,3.1", "0.25 K", "4 EV 2", "1oops", "9".repeat(400)]) {
      expect(parseSliderValue(malformed, EV)).toBeNull();
    }
  });

  it("places the temperature swatch neutral at zero in its asymmetric range", () => {
    const { min, max } = PROOF_PARAMETERS.temperature.range;
    expect(TRACK.temperature).toContain("#c8c8c8 " + (-min / (max - min)) * 100 + "%");
  });
});

describe("precision gestures", () => {
  it("nudges by fine, regular and large steps without accumulating drift", () => {
    const nudge = (start: number, key: string, altKey = false, shiftKey = false) =>
      sliderNudge(start, 0.05, { key, altKey, shiftKey })!;
    expect(nudge(0, "ArrowRight", true)).toBe(0.005);
    expect(nudge(0, "ArrowLeft", false, true)).toBe(-0.5);
    expect(nudge(0, "PageUp")).toBe(0.5);
    expect(nudge(0, "PageDown")).toBe(-0.5);
    expect(nudge(0, "Tab")).toBeNull();
    let value = 0;
    for (let i = 0; i < 10; i++) value = nudge(value, "ArrowRight");
    expect(value).toBe(0.5);
    for (let i = 0; i < 10; i++) value = nudge(value, "ArrowLeft");
    expect(value).toBe(0);
  });

  it("eases a small thumb movement around neutral while preserving direct clicks, Alt and the endpoints", () => {
    const drag = (pixels: number, thumb = true, fine = false) => sliderDrag(pixels, 200, 0, 0, 10, thumb, fine);
    expect(drag(1)).toBeGreaterThan(0);
    expect(drag(1)).toBeLessThan(0.02);
    expect(drag(1, false)).toBe(0.05);
    expect(drag(1, true, true)).toBeCloseTo(0.005);
    for (let dx = 1; dx <= 100; dx++) {
      expect(drag(dx)).toBeGreaterThan(drag(dx - 1));
      expect(drag(-dx)).toBe(-drag(dx));
    }
    expect(drag(20)).toBe(1);
    expect(drag(100)).toBe(5);
    expect(sliderDrag(1, 200, 3, 0, 10, true, false)).toBe(3.05);
    expect(sliderDrag(1, 0, 3, 0, 10, true, false)).toBe(3);
  });
});
