import { PROOF_PARAMETERS } from "../editor/components/proofParameters";
import { EFFECT_BY_ID } from "../editor/effects/catalog";
import { DITHER_METHODS, DITHER_PALETTES, normalizeCreativeEffects } from "../editor/effects/settings";
import { FILM_EMULATIONS } from "./filmEmulations";
import { normalizeStock } from "../editor/studio/model";
import type { EditorSettings, SerializableEditorSettings } from "../types/editor";

// Keep this boundary independent of local archives. Never serialize an editor,
// a history entry, an uploaded blob, an asset name or the document graph here.
export type Cover = { title: string; paper: number; variant: number };
export type RecipeBox = { design: Cover; parent: string | null };
// An optional decoration on V2 recipes and projects. Reading an old or
// malformed decoration must never prevent opening the actual photograph.
export function readBox(value: unknown): RecipeBox | undefined {
  if (!value || typeof value !== "object" || !("design" in value) || !("parent" in value)) return;
  const design = value.design as Partial<Cover> | null;
  if (!design || typeof design.title !== "string" || design.title.length > 24 ||
      typeof design.variant !== "number" || ![0,1,2].includes(design.variant) ||
      typeof design.paper !== "number" || ![0,1,2,3,4].includes(design.paper) ||
      (value.parent !== null && !editionId(value.parent))) return;
  return {design:{title:design.title,variant:design.variant,paper:design.paper},parent:value.parent};
}
export type PublicLook = Partial<SerializableEditorSettings>;
export type Submission = {
  design: Cover; author: string; look: PublicLook; parent: string | null;
};
export type Edition = Submission & { id: string; published: number };
export const editionId = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9]{32}$/.test(id);
const hex = /^#[0-9a-f]{6}$/i;

// Shared by the editor and the publishing worker. Keep the limits in stored
// units and include the wider Film Lab controls (grain, gamma, halo spread).
const signed = { min: -1, max: 1 };
const unit = { min: 0, max: 1 };
const spread = { min: 0, max: 3 };
const ranges = {
  contrast: PROOF_PARAMETERS.contrast.range,
  brightness: PROOF_PARAMETERS.brightness.range,
  highlights: signed, shadows: signed, whites: signed, blacks: signed,
  vibrance: signed, saturation: signed,
  temperature: PROOF_PARAMETERS.temperature.range,
  tint: signed, skinProtect: unit, grain: unit, vignette: unit, sharpness: unit,
  noiseReduction: unit, dehaze: signed, aberration: { min: 0, max: .02 }, structure: signed,
  filmBorderStrength: unit, filmToeStrength: unit, filmToeLength: unit,
  filmShoulderStrength: unit, filmShoulderLength: unit,
  filmGamma: { min: .5, max: 2 }, colorCrossover: unit, lumaDesat: unit,
  halation: PROOF_PARAMETERS.halation.range,
  halationThreshold: unit, halationRadius: { min: 0, max: 4 },
  bloom: unit, bloomThreshold: unit, bloomRadius: spread,
  anamorphicDistortion: unit, anamorphicStreaks: unit,
  godLightStrength: unit, godLightX: unit, godLightY: unit, godLightColorR: unit,
  godLightColorG: unit, godLightColorB: unit, godLightSpecular: unit, godLightRim: unit,
  godLightFalloff: spread, filmEmulationStrength: unit,
} satisfies Partial<Record<keyof PublicLook, typeof unit>>;
const bands = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"] as const;
const mixer = bands.flatMap(band => ["Hue", "Sat", "Lum"].map(control =>
  ("hsl" + band + control) as Extract<keyof PublicLook, `hsl${string}`>));
const flags = ["filmBorder", "protectHighlights", "safeSkinEnabled", "lightCurve"] as const;

function value(v: unknown, range = signed) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < range.min || v > range.max) throw Error("Unsupported grade value");
  return v;
}

export function publicLook(settings: PublicLook): PublicLook {
  const look: PublicLook = {};
  for (const key of Object.keys(ranges) as (keyof typeof ranges)[]) {
    if (settings[key] !== undefined) look[key] = value(settings[key], ranges[key]);
  }
  for (const key of mixer) if (settings[key] !== undefined) look[key] = value(settings[key]);
  for (const key of flags) {
    if (settings[key] === undefined) continue;
    if (typeof settings[key] !== "boolean") throw Error("Unsupported grade switch");
    look[key] = settings[key];
  }
  if (settings.filmEmulation !== undefined) {
    if (!FILM_EMULATIONS.some(f => f.id === settings.filmEmulation)) throw Error("Unknown film");
    look.filmEmulation = settings.filmEmulation;
  }
  const stock = normalizeStock(settings.filmStock);
  look.filmStock = stock ? { ...stock, name: "Edition stock" } : null;
  const curves = settings.curvePoints;
  if (curves) {
    const channel = (list: typeof curves.red) => {
      if (!Array.isArray(list) || list.length < 2 || list.length > 128) throw Error("Unsupported curve");
      return list.map(({ x, y }, index) => {
        if (index && x <= list[index - 1].x) throw Error("Curve points must run from left to right.");
        return { x: value(x, unit), y: value(y, unit) };
      });
    };
    look.curvePoints = {
      master: channel(curves.master), red: channel(curves.red),
      green: channel(curves.green), blue: channel(curves.blue),
    };
  }
  const grade = settings.colorGrading;
  if (grade) {
    const zone = ({ h, s, l }: typeof grade.shadows) => ({ h: value(h, unit), s: value(s, unit), l: value(l) });
    look.colorGrading = {
      shadows: zone(grade.shadows), midtones: zone(grade.midtones),
      highlights: zone(grade.highlights), balance: value(grade.balance),
    };
  }
  // Strip custom text, mask IDs and arbitrary layer IDs, including on imports.
  const effects = settings.creativeEffects?.filter(e => e.enabled && !e.maskPlateId) ?? [];
  if (effects.length > 24) throw Error("Publish up to 24 global effects per edition.");
  for (const effect of effects) {
    if (!EFFECT_BY_ID.has(effect.effect) ||
        typeof effect.dither !== "string" || !Object.hasOwn(DITHER_METHODS, effect.dither) ||
        typeof effect.palette !== "string" || !Object.hasOwn(DITHER_PALETTES, effect.palette) ||
        !Array.isArray(effect.customPalette) || effect.customPalette.length < 2 || effect.customPalette.length > 16 ||
        !effect.customPalette.every(c => typeof c === "string" && hex.test(c))) throw Error("Invalid effect");
  }
  look.creativeEffects = normalizeCreativeEffects(effects.map((e, i) => ({ ...e, id: "edition-" + i, glyphs: undefined })));
  return look;
}

export function applyEdition(current: EditorSettings, look: PublicLook): EditorSettings {
  const sanitized = publicLook(look);
  // A previously imported layer can now belong to a mask. Its ID must keep
  // addressing that same layer after another edition replaces the global look.
  const retained = current.creativeEffects.filter(effect => effect.maskPlateId);
  const ids = new Set(retained.map(effect => effect.id));
  const imported = (sanitized.creativeEffects ?? []).map(effect => {
    let id = effect.id;
    while (ids.has(id)) id += "-copy";
    ids.add(id);
    return { ...effect, id };
  });
  return {
    ...current, ...sanitized, appliedRecipeId: null, recipeIntensity: 1,
    creativeEffects: [...imported, ...retained],
  };
}

function label(text: unknown, limit:number) {
  if(typeof text!=="string" || !text.trim() || text.length>limit ||
    /[<>\p{Cc}\p{Cf}\p{Cs}]/u.test(text)) throw Error("Check the title and artist name.");
  return text.trim();
}

export function submission(input: Submission): Submission {
  const { title,paper,variant } = input.design;
  if (!Number.isInteger(paper) || paper<0 || paper>4 || !Number.isInteger(variant) || variant<0 || variant>2) throw Error("Unknown artwork.");
  if (input.parent !== null && !editionId(input.parent)) throw Error("Unknown parent.");
  const look = publicLook(input.look);
  if (look.brightness === undefined || !look.filmEmulation) throw Error("Missing recipe.");
  return {design:{title:label(title,24),paper,variant},author:label(input.author,32),look,parent:input.parent};
}
