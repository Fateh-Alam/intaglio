import { describe, expect, it } from "vitest";
import { EFFECTS, EFFECT_BY_ID } from "../../app/editor/effects/catalog";
import { createEffect, DITHER_METHODS, normalizeCreativeEffects } from "../../app/editor/effects/settings";
import { STUDIO_LOOKS, createLookLayers } from "../../app/editor/effects/studioLooks";
import { hydrateEditorSettings, serializeEditorSettings } from "../../app/editor/pageTypes";
import { ditherRgba, sortRgba } from "../../app/editor/render/creative/raster";

describe("creative effect stacks", () => {
  it("keeps identifiers unique and every recipe layer addressable", () => {
    expect(EFFECT_BY_ID.size).toBe(EFFECTS.length);
    expect(new Set(STUDIO_LOOKS.map(({ id }) => id)).size).toBe(STUDIO_LOOKS.length);
    expect(STUDIO_LOOKS.filter(({ group }) => group !== "Classic Recipes")).toHaveLength(179);
    for (const look of STUDIO_LOOKS) {
      expect(look.layers.length).toBeGreaterThan(0);
      for (const [effect] of look.layers) expect(EFFECT_BY_ID.has(effect)).toBe(true);
    }
  });

  it("keeps each Darkroom stack independently editable and serializable", () => {
    const looks = STUDIO_LOOKS.filter(look => look.group === "Darkroom");
    expect(looks).toHaveLength(8);
    for (const look of looks) {
      const layers = createLookLayers(look);
      expect(layers.length).toBeGreaterThanOrEqual(3);
      expect(layers.every(layer => layer.tuning?.length === 4)).toBe(true);
      expect(normalizeCreativeEffects(layers)).toEqual(layers);
      const second = createLookLayers(look);
      expect(layers.every((layer, i) => layer.id !== second[i].id)).toBe(true);
    }
  });

  it("restores stack order and exact parameters and starts older documents with an empty stack", () => {
    const layers = [
      { ...createEffect("dither", "dither-1"), enabled: false, palette: "custom" as const, customPalette: ["#123456", "#aa5588", "#f0e1d2"] },
      { ...createEffect("ascii-studio", "characters-1"), glyphs: " ·░▓█", opacity: 0.45, phase: 0.23 },
    ];
    const saved = serializeEditorSettings({ ...hydrateEditorSettings(), creativeEffects: layers });
    expect(hydrateEditorSettings(saved).creativeEffects).toEqual(layers);
    expect(hydrateEditorSettings({}).creativeEffects).toEqual([]);
  });

  it("bounds archive values and removes unknown effects safely", () => {
    const layers = normalizeCreativeEffects([
      { effect: "unknown" },
      { effect: "characters", id: "one", size: 9000, opacity: -3, angle: -5000, light: "bad", glyphs: "x".repeat(70) },
      { effect: "dither", id: "one", palette: "invalid", detail: NaN },
    ]);
    expect(layers).toHaveLength(2);
    expect(layers[0]).toMatchObject({ id: "one", size: 120, opacity: 0, angle: -180, light: "#e9efdf", glyphs: "x".repeat(64) });
    expect(layers[1]).toMatchObject({ id: "one-copy", palette: "mono", detail: 1 });
  });
});

describe("raster effects", () => {
  it("dithers deterministically into palette colors without changing alpha", () => {
    const input = Uint8Array.from({ length: 17 * 13 * 4 }, (_, i) => i % 4 === 3 ? 255 : (i * 11) % 256);
    input[3] = 0;
    for (const dither of Object.keys(DITHER_METHODS) as (keyof typeof DITHER_METHODS)[]) {
      const config = { ...createEffect("dither", "test"), dither };
      const a = input.slice(), b = input.slice();
      ditherRgba(a, 17, 13, config);
      ditherRgba(b, 17, 13, config);
      expect(a).toEqual(b);
      expect(a.slice(0, 4)).toEqual(input.slice(0, 4));
      for (let i = 4; i < a.length; i += 4) {
        expect(a[i] === 0 || a[i] === 255).toBe(true);
        expect(a[i]).toBe(a[i + 1]);
        expect(a[i + 1]).toBe(a[i + 2]);
        expect(a[i + 3]).toBe(255);
      }
    }
  });

  // Recorded on the native Metal raster from uniform grey inputs. A one-step
  // change in error propagation alters the final scanline of each patch.
  for (const patch of [
    { dither: "floyd", palette: "sepia", side: 24, value: 79, lightRed: 118,
      count: 507, last: "111111011111111111111111" },
    { dither: "stucki", palette: "mono", side: 64, value: 148, lightRed: 255,
      count: 2384, last: "1010110101010101110110110110101010010110101010111010101010101011" },
  ] as const) {
    it(`matches Metal's ${patch.dither} diffusion across alternating scanlines`, () => {
      const { dither, palette, side, value, lightRed } = patch;
      const pixels = Uint8Array.from({ length: side * side * 4 }, (_, i) => i % 4 === 3 ? 255 : value);
      ditherRgba(pixels, side, side, { ...createEffect("dither", "test"), dither, palette });

      // WebGL reads the image from the bottom up. Diffusion starts at the top.
      const light = pixels.filter((_, i) => i % 4 === 0).map(r => Number(r === lightRed));
      expect(light.reduce((sum, bit) => sum + bit, 0)).toBe(patch.count);
      expect(light.slice(0, side).join("")).toBe(patch.last);
    });
  }

  it("starts a new radial band on exact multiples of the six-pixel period", () => {
    const width = 365, height = 241;
    const pixels = Uint8Array.from({ length: width * height * 4 }, (_, i) => i % 4 === 3 ? 255 : 128);
    // Aurora's 570×375 export samples grey 19 just below this ring's threshold.
    pixels.set([19, 19, 19, 255], 4 * (202 * width + 355));
    ditherRgba(pixels, width, height, { ...createEffect("dither", "test"), dither: "radial" });
    const redAt = (x: number, y: number) => pixels[4 * (y * width + x)];
    expect(redAt(0, 0)).toBe(255);
    expect(redAt(355, 202)).toBe(0);
    // (90,216) and (54,240) have lengths 234 and 246 respectively.
    for (const [x, y] of [[90, 216], [54, 240]]) {
      expect(redAt(x, y)).toBe(255);
      expect(redAt(y, x)).toBe(255);
      expect(redAt(x - 1, y)).toBe(0);
    }
  });

  it("sorts pixels within bright runs and leaves the dark separators in place", () => {
    const input = Uint8Array.from([220, 160, 4, 250, 150, 10].flatMap((level) => [level, level, level, 255]));
    sortRgba(input, 6, 1, { ...createEffect("pixel-sort", "test"), size: 120, detail: 0.4 });
    expect(Array.from(input.filter((_, index) => index % 4 === 0))).toEqual([160, 220, 4, 150, 250, 10]);
  });
});
