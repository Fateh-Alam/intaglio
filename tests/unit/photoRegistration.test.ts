import { describe, it, expect } from "vitest";
import { estimateAlignment, warpFrame } from "../../app/lib/photoRegistration";

// A continuous test chart sampled independently in both views, including
// clipped highlights, fine texture and strong architectural edges.
function chart(width: number, height: number, dx = 0, dy = 0, scale = 1, gain = 1) {
  const data = new Uint8ClampedArray(width * height * 4);
  const cx = (width - 1) / 2, cy = (height - 1) / 2;
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = (i - dx - cx) / scale + cx;
      const y = (j - dy - cy) / scale + cy;
      const u = x / width, v = y / height;
      const tone =
        62 + 15 * Math.sin(31 * u + 19 * v) + 20 * Math.cos(22 * u - 27 * v) +
        15 * Math.cos(173 * (u * u + v * v)) +
        (u > 0.33 && v < 0.62 ? 60 : 0) +
        ((u - 0.3) ** 2 + (v - 0.72) ** 2 < 0.02 ? 110 : 0);
      data.set([tone * gain, tone * gain * 1.1, tone * gain * 0.8, 255], 4 * (j * width + i));
    }
  return { width, height, data };
}

describe("frame alignment", () => {
  it("recovers translation despite a brighter bracket with clipped highlights", () => {
    const a = chart(241, 159), b = chart(241, 159, -9, 6, 1, 1.75);
    const result = estimateAlignment(a, b);
    expect(result.confidence).toBeGreaterThan(0.5);
    expect(result.dx).toBeCloseTo(-9, 0);
    expect(result.dy).toBeCloseTo(6, 0);
    expect(result.scale).toBeCloseTo(1, 2);
  });

  it("accounts for focus breathing, odd dimensions and a fractional shift", () => {
    const a = chart(533, 369), b = chart(533, 369, 6.5, -3.75, 1.026);
    const result = estimateAlignment(a, b);
    expect(result.confidence).toBeGreaterThan(0.7);
    expect(result.dx).toBeCloseTo(6.5, 0);
    expect(result.dy).toBeCloseTo(-3.75, 0);
    expect(result.scale).toBeCloseTo(1.026, 2);
    const aligned = warpFrame(a, b, result);
    let before = 0, after = 0;
    for (let i = 0; i < a.data.length; i += 4) {
      if (!aligned.data[i + 3]) continue;
      before += Math.abs(b.data[i] - a.data[i]);
      after += Math.abs(aligned.data[i] - a.data[i]);
    }
    expect(after).toBeLessThan(before * 0.2);
  });

  it("retains the shared structure when defocus removes fine detail", () => {
    const w = 533, h = 369;
    const a = chart(w, h), b = chart(w, h, -4, 3, 1.025);
    const original = b.data.slice();
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let sum = 0, count = 0;
        for (let j = Math.max(0, y - 4); j <= Math.min(h - 1, y + 4); j++)
          for (let i = Math.max(0, x - 4); i <= Math.min(w - 1, x + 4); i++) {
            sum += original[4 * (j * w + i)];
            count++;
          }
        const at = 4 * (y * w + x);
        b.data.fill(sum / count, at, at + 3);
      }
    const result = estimateAlignment(a, b);
    expect(result.dx).toBeCloseTo(-4, 0);
    expect(result.dy).toBeCloseTo(3, 0);
    expect(result.scale).toBeCloseTo(1.025, 2);
  });

  it("registers 16-bit grid edges without locking onto the sampling interval", () => {
    const width = 1500, height = 1000, dx = 50, dy = -25;
    const a = new Uint16Array(width * height * 4), b = new Uint16Array(a.length);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = 4 * (y * width + x), j = 4 * ((y + dy) * width + x + dx);
        const v = 30 + (Math.floor(x / 90) * 11 + Math.floor(y / 40) * 17) % 137 +
          (x > width * 0.43 && x < width * 0.67 && y < height * 0.65 ? 60 : 0);
        a[i] = a[i + 1] = a[i + 2] = v * 180;
        a[i + 3] = 65535;
        if (y + dy < 0 || x + dx >= width) continue;
        b[j] = b[j + 1] = b[j + 2] = Math.min(65535, v * 306);
        b[j + 3] = 65535;
      }
    const result = estimateAlignment({ width, height, data: a }, { width, height, data: b });
    expect(result.dx).toBeCloseTo(dx, 0);
    expect(result.dy).toBeCloseTo(dy, 0);
  });

  it("leaves low-information and repeated patterns alone", () => {
    const a = chart(96, 80);
    const fallback = { dx: 0, dy: 0, scale: 1, confidence: 0 };
    a.data.fill(128);
    expect(estimateAlignment(a, a)).toEqual(fallback);
    for (let i = 0; i < a.data.length; i += 4) a.data[i] = i % 32;
    expect(estimateAlignment(a, a)).toEqual(fallback);
    for (let i = 0; i < a.data.length; i += 4) a.data[i + 1] = Math.floor(i / (4 * a.width)) % 5;
    expect(estimateAlignment(a, a)).toEqual(fallback);
    expect(warpFrame(a, a, { ...fallback, dx: 2, confidence: 0.29 })).toBe(a);
    expect(() => estimateAlignment(a, chart(96, 79))).toThrow(/matching dimensions/);
  });

  it("warps full 16-bit data with alpha weighting and a transparent border", () => {
    const a = chart(3, 1);
    const data = new Uint16Array([257, 900, 16, 65535, 259, 32000, 612, 65535, 65535, 0, 0, 0]);
    const original = data.slice();
    const b = { ...a, data };
    const out = warpFrame(a, b, { dx: 0.5, dy: 0, scale: 1, confidence: 1 });
    expect(out.data).toBeInstanceOf(Uint16Array);
    expect([...out.data]).toEqual([258, 16450, 314, 65535, 259, 32000, 612, 32768, 0, 0, 0, 0]);
    expect(b.data).toEqual(original);
  });

  it("does not allocate another frame when the input is already aligned", () => {
    const a = chart(183, 129);
    expect(warpFrame(a, a, estimateAlignment(a, a))).toBe(a);
  });
});
