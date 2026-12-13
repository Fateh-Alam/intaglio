import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, hydrateEditorSettings, serializeEditorSettings } from "../../app/editor/pageTypes";
import { opticalPadding } from "../../app/editor/render/glowLayout";
import { applyRecipe } from "../../app/lib/recipeEngine";
import { PRESETS } from "../../app/lib/presets";

describe("Photographic controls", () => {
  it.each(PRESETS)("fades $name without switching stocks halfway through", (recipe) => {
    const film = recipe.settings.film!;
    let settings = { ...DEFAULT_SETTINGS, rotate: 3 };
    for (const amount of [0, 0.25, 0.49, 0.5, 0.51, 0.75, 1, 0.25, 0]) {
      settings = applyRecipe(settings, recipe, amount);
      expect(settings.rotate).toBe(3);
      if (recipe.settings.raw?.safeSkinEnabled) {
        expect(settings.safeSkinEnabled ? 1 : settings.skinProtect).toBeCloseTo(amount);
      }
      if (recipe.settings.raw?.protectHighlights) expect(settings.protectHighlights).toBe(amount > 0);
      expect(settings.filmEmulation).toBe(amount ? film.filmEmulation : "none");
      expect(settings.filmEmulationStrength).toBeCloseTo(amount ? amount * (film.filmEmulationStrength ?? 1) : 1);
      const opacity = settings.filmBorder ? settings.filmBorderStrength : 0;
      expect(opacity).toBeCloseTo(film.filmBorder ? amount : 0);
    }
  });

  it("preserves an old solid film frame and remembers fractional opacity", () => {
    expect(hydrateEditorSettings({filmBorder: true}).filmBorderStrength).toBe(1);
    const framed = { ...DEFAULT_SETTINGS, filmBorder: true, filmBorderStrength: 0.35 };
    expect(hydrateEditorSettings(serializeEditorSettings(framed))).toMatchObject({
      filmBorder: true, filmBorderStrength: 0.35,
    });
  });

  it("includes vertical fringing in the padding of portrait export tiles", () => {
    const settings = { ...DEFAULT_SETTINGS, aberration: 0.02 };
    expect(opticalPadding(settings, 2000, 5000)).toBe(100);
    expect(opticalPadding(settings, 5000, 2000)).toBe(100);
  });
});
