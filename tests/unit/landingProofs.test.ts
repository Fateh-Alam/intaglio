import { describe, expect, it, vi } from "vitest";
import { EFFECT_TILES, filterProofs, STOCK_TILES } from "../../app/components/landing/proofs";
import { TileRenderer } from "../../app/components/landing/TileRenderer";
import { EFFECTS } from "../../app/editor/effects/catalog";
import { byId } from "../../app/guide/reference";
import { FILM_EMULATIONS } from "../../app/lib/filmEmulations";
import { appLinks } from "../../app/lib/useAppLinks";
import { LEGACY_WEB_ORIGIN } from "../../app/lib/brand";

describe("Landing page proofs", () => {
  it("pairs every rendered effect and film with its own pinned lesson", () => {
    const tiles = [...STOCK_TILES, ...EFFECT_TILES];
    expect(EFFECT_TILES).toHaveLength(EFFECTS.length);
    expect(STOCK_TILES).toHaveLength(FILM_EMULATIONS.filter(stock => stock.id !== "none").length);
    expect(new Set(tiles.map(tile => tile.id)).size).toBe(tiles.length);
    for (const tile of tiles) {
      const lesson = byId.get(tile.id);
      expect(lesson?.title).toBe(tile.name);
      const treatment = tile.settings.filmEmulation ?? tile.settings.creativeEffects?.[0].effect;
      expect(tile.id).toBe((tile.settings.filmEmulation ? "film-" : "effect-") + treatment);
      const visit = appLinks(LEGACY_WEB_ORIGIN + "/?recover=1");
      expect(visit.sample + tile.id).toBe("/editor?recover=1&sample=1&lesson=" + tile.id);
    }
  });

  it("probes WebGL once when the whole sheet is unsupported and settles requests after close", async () => {
    const getContext = vi.fn(() => null);
    vi.stubGlobal("document", { createElement: () => ({ getContext }) });
    try {
      const renderer = new TileRenderer();
      const requests = STOCK_TILES.map(tile => renderer.render(tile.settings));
      expect((await Promise.all(requests)).every(url => url === null)).toBe(true);
      expect(getContext).toHaveBeenCalledTimes(1);
      renderer.dispose();
      const closed = new TileRenderer();
      closed.dispose();
      expect(await closed.render({})).toBeNull();
      expect(getContext).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("searches family and title together without changing catalogue order", () => {
    const sample = EFFECT_TILES[0];
    expect(filterProofs("All", "   ")).toEqual(EFFECT_TILES);
    expect(filterProofs(sample.group, "  " + sample.group + "  " + sample.name.toUpperCase())).toContain(sample);
    expect(filterProofs(sample.group, "")).toEqual(EFFECT_TILES.filter(tile => tile.group === sample.group));
    expect(filterProofs("All", "no known effect called this")).toEqual([]);
  });
});
