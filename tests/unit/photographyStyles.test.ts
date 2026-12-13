import { describe, expect, it } from "vitest";
import { EFFECTS } from "../../app/editor/effects/catalog";
import { adjustDial, PHOTO_FAMILIES, withStyle } from "../../app/editor/effects/photography";
import { createEffect, normalizeCreativeEffects } from "../../app/editor/effects/settings";
import { EXPOSURE_BLENDS, exposureMode, normalizeExposure } from "../../app/editor/studio/model";
import { DEFAULT_TITLES, TITLE_CARDS } from "../../app/editor/text/titleModel";
import { hydrateEditorSettings, serializeEditorSettings } from "../../app/editor/pageTypes";

describe("photography styles", () => {
  it("round trips every style on a masked, partially transparent layer with its own caption", () => {
    let choices = 0;
    for (const { id } of EFFECTS) {
      const family = PHOTO_FAMILIES[id];
      if (!family) continue;
      const layer = { ...createEffect(id, "original"), opacity: .42, maskPlateId: "plate-2", glyphs: "User caption" };
      expect(normalizeCreativeEffects([layer])).toEqual([layer]);
      for (const choice of family.styles) {
        const result = withStyle(layer, choice);
        expect(result).toMatchObject({ id: "original", opacity: .42, maskPlateId: "plate-2", glyphs: "User caption" });
        const saved = serializeEditorSettings({ ...hydrateEditorSettings(), creativeEffects: [result] });
        expect(hydrateEditorSettings(saved).creativeEffects).toEqual([result]);
        family.dials.forEach(({ min }, i) => {
          expect(result.tuning![i]).toBeGreaterThanOrEqual(min);
          expect(result.tuning![i]).toBeLessThanOrEqual(1);
          expect(adjustDial(result, i, 0)[i]).toBe(0);
        });
        choices++;
      }
    }
    expect(Object.keys(PHOTO_FAMILIES)).toHaveLength(12);
    expect(choices).toBe(36);
  });

  it("uses safe limits on malformed settings and does not modify old edits", () => {
    const layer = createEffect("motion-blur", "pan");
    expect(normalizeCreativeEffects([{ ...layer, tuning: ["bad", -5, Infinity, 8] }])[0].tuning).toEqual([0, -1, 0, 1]);
    expect(normalizeCreativeEffects([{ ...layer, tuning: [.1] }])).toEqual([layer]);
    expect(adjustDial(layer, 0, .4)).toEqual([.4, 0, 0, 0]);
    expect(layer.tuning).toBeUndefined();
  });

  it("restores every double exposure mode with a stable shader index", () => {
    const assetId = "exposure-" + "a".repeat(32);
    const modes = ["normal", "screen", "multiply", "lighten", "darken", "overlay", "difference", "add", "exclusion"];
    expect(EXPOSURE_BLENDS).toEqual(modes);
    EXPOSURE_BLENDS.forEach((blend, i) => {
      const restored = normalizeExposure({ assetId, blend })!;
      expect(restored.blend).toBe(blend);
      expect(exposureMode(restored.blend)).toBe(i);
    });
  });

  it("keeps photographer lettering in all new text layouts", () => {
    const original = { ...DEFAULT_TITLES, layers: DEFAULT_TITLES.layers.map(l => ({...l, text: "Own " + l.id})) };
    for (const id of ["field-note", "imprint", "cover-line"]) {
      const result = TITLE_CARDS.find(c => c.id === id)!.apply(original, .75);
      expect(result.layers.map(l => l.text)).toEqual(original.layers.map(l => l.text));
      expect(result.layers.some(l => l.enabled)).toBe(true);
    }
  });
});
