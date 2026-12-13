import { describe, it, expect } from "vitest";
import { runTool, initial, hdrPng, merge, type Frame } from "../../app/lib/photoTools";
import { connectedObject } from "../../app/lib/selection";
import { rasterPlan } from "../../app/editor/render/creative/raster";
import { normalizeCreativeEffects } from "../../app/editor/effects/settings";
function gray(w: number, h: number, value: (x: number, y: number) => number): Frame {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const c = value(x, y);
      data.set([c, c, c, 255], (x + y * w) * 4);
    }
  return { width: w, height: h, data };
}
describe("local photo tools", () => {
  it("maps a rectangle back to itself and rejects crossing guides", () => {
    const image = gray(23, 14, (x, y) => x * 3 + y),
      points = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ];
    expect(runTool("perspective", [image], { ...initial, points })).toEqual(image.data);
    expect(() =>
      runTool("perspective", [image], { ...initial, points: [points[0], points[2], points[3], points[1]] }),
    ).toThrow(/guides/);
    points[0].x = 0.3;
    expect(runTool("perspective", [image], { ...initial, points })[0]).toBe(20);
  });
  it("separates texture without altering the source and develops negatives", () => {
    const frame = gray(15, 13, (x) => (x % 2 ? 255 : 0));
    const identity = runTool("separate", [frame], { ...initial, texture: 1 });
    expect(identity).toEqual(frame.data);
    const base = runTool("separate", [frame], { ...initial, texture: 0 });
    expect(base[4]).toBeLessThan(255);
    expect(base[8]).toBeGreaterThan(0);
    const positive = runTool("negative", [frame], { ...initial, mono: true });
    expect([...positive.slice(0, 8)]).toEqual([255, 255, 255, 255, 0, 0, 0, 255]);
    expect(frame.data[0]).toBe(0);
  });
  it("matches the surrounding tone for healing while cloning samples exactly", () => {
    const frame = gray(31, 31, (x, y) => (x < 15 ? 40 : x === 23 && y === 15 ? 220 : 100));
    const brush = (heal: boolean) =>
      runTool("heal", [frame], {
        ...initial,
        strokes: [
          { heal, opacity: 1, radius: 0.1, source: { x: 5 / 30, y: 0.5 }, points: [{ x: 23 / 30, y: 0.5 }] },
        ],
      })[(15 * 31 + 23) * 4];
    expect(brush(false)).toBe(40);
    expect(brush(true)).toBe(100);
  });
  it("keeps focus, and chooses opposite sharp regions of a stack", () => {
    const left = gray(120, 96, (x) => (x < 60 ? 255 * (x % 2) : 120)),
      right = gray(120, 96, (x) => (x >= 60 ? 255 * (x % 2) : 120));
    const out = runTool("stack", [left, right], initial);
    expect(out[4 * (120 * 48 + 31)]).toBe(255);
    expect(out[4 * (120 * 48 + 91)]).toBe(255);
    const map = { width: 120, height: 96, data: new Uint8Array(120 * 96) };
    expect(runTool("blur", [left], { ...initial, focus: 0 }, map)).toEqual(left.data);
    const bokeh = runTool("blur", [left], { ...initial, focus: 1, aperture: 1, blades: 6 }, map);
    expect(bokeh[4 * (120 * 48 + 31)]).toBeLessThan(255);
    expect(() => runTool("blur", [left], initial)).toThrow(/map/);
    expect(() => runTool("merge", [left, gray(30, 12, () => 0)], initial)).toThrow(/aligned/);
  });
  it("writes high-bit-depth BT.2020/PQ data in exposure order with highlight headroom", async () => {
    const a = gray(12, 1, (x) => (x ? 220 : 30)),
      b = gray(12, 1, (x) => (x ? 255 : 140));
    const row = merge([a, b], 4, true);
    expect(row).toEqual(merge([b, a], 4, true));
    expect(row[7] * 256 + row[8]).toBeGreaterThan(38000);
    const png = new Uint8Array(await (await hdrPng([a, b], 4)).arrayBuffer());
    expect(png[24]).toBe(16);
    expect([...png.slice(37, 45)]).toEqual([99, 73, 67, 80, 9, 16, 0, 1]);
  });
  it("uses the stronger edge and refines partially covered hair", () => {
    const frame = gray(13, 9, (x) => (x < 5 ? 10 : x === 5 ? 120 : 230)),
      seeds = [
        { x: 0, y: 0.5, remove: false },
        { x: 1, y: 0.5, remove: true },
      ];
    const result = connectedObject(frame, seeds, 100, 0.98, 1);
    expect(result[0]).toBe(255);
    expect(result[12]).toBe(0);
    expect(result[5]).toBeGreaterThan(0);
    expect(result[5]).toBeLessThan(255);
  });
  it("bounds the tiled pattern and preserves diffusion between chunks", () => {
    const layer = normalizeCreativeEffects([{ effect: "dither", dither: "floyd", size: 1 }])[0];
    const p = rasterPlan(layer, 6000, 4000);
    expect(p.dispatches).toBeGreaterThan(1);
    expect(p.bytes).toBe((p.width * p.height + 1) * 16);
    const sort = rasterPlan({ ...layer, effect: "pixel-sort", angle: -90 }, 6000, 4000);
    expect(sort.width).toBe(1024);
    expect(sort.nx).toBe(1024);
    expect(sort.constants[13]).toBe(1);
  });
});
