import type { EditorSettings } from "../../types/editor";
import { EFFECTS } from "../../editor/effects/catalog";
import { createEffect } from "../../editor/effects/settings";
import { STOCKS } from "../../editor/onboarding/chapters";

export interface Proof {
  /** Also the page key used in the guide and pinned practice. */
  id: string;
  name: string;
  group: string;
  settings: Partial<EditorSettings>;
}

export const STOCK_TILES: Proof[] = STOCKS.map(stock => ({
  id: "film-" + stock.id, name: stock.name, group: stock.category,
  settings: { filmEmulation: stock.id, filmEmulationStrength: 1, grain: 0.08 },
}));

export const EFFECT_TILES: Proof[] = EFFECTS.map(effect => ({
  id: "effect-" + effect.id, name: effect.name, group: effect.group,
  settings: { creativeEffects: [createEffect(effect.id, "tile-" + effect.id)] },
}));

export function filterProofs(group: string, query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return EFFECT_TILES.filter(tile => {
    if (group !== "All" && tile.group !== group) return false;
    const caption = (tile.name + " " + tile.group).toLowerCase();
    return terms.every(word => caption.includes(word));
  });
}
