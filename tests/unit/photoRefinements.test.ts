import { describe, expect, it } from "vitest";
import { initial, runTool, type Frame } from "../../app/lib/photoTools";

function gray(width: number, height: number, value: (x: number, y: number) => number): Frame {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = value(x, y);
      data.set([v, v, v, 255], 4 * (x + width * y));
    }
  return { width, height, data };
}

describe("photo tool control response", () => {
  it("spreads small highlights without blowing out an evenly lit sky", () => {
    const map = { width: 80, height: 64, data: new Uint8Array(80 * 64) };
    const flat = gray(80, 64, () => 237);
    const light = gray(80, 64, (x, y) => Math.hypot(x - 40, y - 32) <= 2 ? 237 : 31);
    const blur = (frame: Frame, bloom: number) =>
      runTool("blur", [frame], { ...initial, focus: 1, aperture: 1, bloom }, map);
    expect(blur(flat, 1)).toEqual(flat.data);
    const edge = 4 * (32 * 80 + 43);
    expect(blur(light, 1)[edge]).toBeGreaterThan(blur(light, 0)[edge]);
  });

  it("keeps the sampled film base stable through dust and rejects empty borders", () => {
    const film = gray(41, 41, (x, y) =>
      Math.abs(x - 20) < 2 && Math.abs(y - 20) < 2 ? 233 : x < 4 ? 0 : 95);
    const develop = () => runTool("negative", [film], { ...initial, base: { x: 0.5, y: 0.5 } });
    const patch = 4 * (20 * 41 + 11);
    const clean = develop()[patch];
    expect(clean).toBeGreaterThan(0);
    film.data[4 * (20 * 41 + 20)] = 2;
    expect(develop()[patch]).toBe(clean);
    for (let y = 19; y <= 21; y++)
      for (let x = 19; x <= 21; x++) film.data[4 * (y * 41 + x) + 3] = 0;
    expect(() => develop()).toThrow(/opaque/);
  });

  it("follows a changing background along a scratch while clone preserves its source", () => {
    const frame = gray(129, 64, (x, y) => y < 25 ? 50 : y === 45 && x >= 18 && x <= 105 ? 0 : 70 + x);
    const brush = (heal: boolean) => runTool("heal", [frame], {
      ...initial,
      strokes: [{
        heal, opacity: 1, radius: 0.11, source: { x: 18 / 128, y: 15 / 63 },
        points: [18, 105].map(x => ({ x: x / 128, y: 45 / 63 })),
      }],
    });
    const healed = brush(true), cloned = brush(false);
    for (const x of [18, 50, 73, 105]) {
      const i = 4 * (45 * 129 + x);
      expect(Math.abs(healed[i] - (70 + x))).toBeLessThan(7);
      expect(cloned[i]).toBe(50);
    }
  });

  it("responds to subpixel frequency radii on small previews", () => {
    const frame = gray(120, 96, x => x < 60 ? 0 : 255);
    const edge = (radius: number) =>
      runTool("separate", [frame], { ...initial, texture: 0, radius })[4 * (48 * 120 + 59)];
    expect(edge(0.001)).toBeGreaterThan(0);
    expect(edge(0.002)).toBeGreaterThan(edge(0.001));
    expect(edge(0.003)).toBeGreaterThan(edge(0.002));
  });

  it("rejects bright motion in deep shadow without discarding dim exposure detail", () => {
    const dark = gray(128, 32, () => 2);
    const original = gray(128, 32, () => 6);
    const bright = gray(128, 32, x => x < 16 ? 181 : 27);
    const combine = (deghost: boolean) =>
      runTool("merge", [original, dark, bright], { ...initial, deghost });
    const on = combine(true), off = combine(false);
    expect(on[0]).toBeLessThan(10);
    expect(off[0]).toBeGreaterThan(45);
    expect(on[4 * 22]).toBeGreaterThan(6);
    expect(on[4 * 22]).toBe(off[4 * 22]);
  });
});
