import { describe, it, expect } from "vitest";
import { checkBudget, runTool, initial, merge, fromLinearRaw, type PhotoFrame } from "../../app/lib/photoTools";
import { processPhoto } from "../../app/lib/photoJob";
import { encodePng16, decodePng16 } from "../../app/lib/photoPng";

function deep(width = 64, height = 48) {
  const data = new Uint16Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const n = 10001 + i * 13;
    data.set([n, n + 242, n + 1, 65535], i * 4);
  }
  return { width, height, data };
}
const corners = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

describe("Photo tools precision and alignment", () => {
  it("retains low bits through each tool and clamps out-of-range values", () => {
    const frame = deep();
    const depth = { width: 64, height: 48, data: new Uint8Array(64 * 48) };
    for (const tool of ["separate", "heal", "perspective", "blur", "negative", "stack", "merge"] as const) {
      const out = runTool(tool, [frame, frame], { ...initial, texture: 1, points: corners, focus: 0 }, depth);
      expect(out, tool).toBeInstanceOf(Uint16Array);
      expect(out.some(code => code % 257 !== 0), tool).toBe(true);
      if (!["negative", "merge"].includes(tool)) expect(out, tool).toEqual(frame.data);
    }
    const black = runTool("separate", [frame], { ...initial, texture: 1, light: -1 });
    expect(black[0]).toBe(0);
    const white = runTool("separate", [frame], { ...initial, texture: 1, light: 1 });
    expect(white.at(-2)).toBe(65535);
  });
  it("keeps 16-bit copies at their original dimensions from PNG and linear RGB", async () => {
    const image = deep();
    const { width, height } = image, png = encodePng16(image);
    const raw = { width, height, pixels: image.data.filter((_, i) => i % 4 < 3) };
    for (const source of [{ width, height, png }, raw]) {
      const result = await processPhoto({ tool: "separate", frames: [source], options: { ...initial, texture: 1 }, hdr: false });
      const pixels = decodePng16(new Uint8Array(await result.blob!.arrayBuffer()))!;
      expect(pixels).toEqual("png" in source ? image : fromLinearRaw(raw));
    }
    expect(raw.pixels[0]).toEqual(10001);
  });
  it("ignores missing frame edges, and suppresses inconsistent exposure in moving regions", () => {
    const make = (v: number, alpha = 255): PhotoFrame => ({
      width: 1, height: 1, data: new Uint8ClampedArray([v, v, v, alpha]),
    });
    const ref = make(145);
    const original = merge([ref, make(190, 0)], 2, false);
    const changed = merge([ref, make(250)], 2, false);
    const still = merge([ref, make(20)], 2, false, true);
    // Both the invisible frame and the moving dark subject are excluded.
    expect(original[0]).toEqual(still[0]);
    expect(changed[0]).not.toEqual(still[0]);
    expect(original[3]).toBe(255);
  });
  it("raises mixed sources to 16-bit and warns about a flat stack", async () => {
    const flat = deep();
    flat.data.fill(65535);
    const second = { width: 64, height: 48, data: new Uint8ClampedArray(flat.data.length).fill(255) };
    const result = await processPhoto({ tool: "stack", frames: [second, flat], options: initial, hdr: false });
    expect(result.alignments[0].confidence).toBeLessThan(0.3);
    expect(decodePng16(new Uint8Array(await result.blob!.arrayBuffer()))).toEqual(flat);
    await expect(processPhoto({ tool: "merge", frames: [second, deep(63)], options: initial, hdr: true })).rejects.toThrow(/matching/);
  });
  it("applies the memory guard before loading a large sequence", () => {
    expect(() => checkBudget("stack", 6000, 4000, 2, true)).not.toThrow();
    expect(() => checkBudget("stack", 6000, 4000, 8, true)).toThrow(/large/);
    expect(() => checkBudget("negative", 8000, 7000, 1, true)).toThrow(/48 MP/);
  });
});
