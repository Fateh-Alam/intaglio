import { EFFECTS, EFFECT_BY_ID } from "../editor/effects/catalog";
import { createEffect, isDiffusionMethod } from "../editor/effects/settings";
import { createLookLayers, STUDIO_LOOKS } from "../editor/effects/studioLooks";
import { FILM_EMULATIONS } from "../lib/filmEmulations";
import { PRESETS } from "../lib/presets";
import { applyRecipe } from "../lib/recipeEngine";
import { DEFAULT_SETTINGS } from "../editor/pageTypes";
import type { EditorSettings } from "../types/editor";

const examples: Record<string, [string, Partial<EditorSettings>]> = {
  backlight: ["Lift the dark wheel", { brightness: 0.15, shadows: 0.38, highlights: -0.24 }],
  street: ["Last light", { temperature: 0.25, highlights: -0.22 }],
  night: ["Light around the window", { brightness: -0.5, bloom: 0.52, bloomThreshold: 0.4, bloomRadius: 1.8 }],
  postcard: ["Press 400", { filmEmulation: "kodak_tri_x_400", filmEmulationStrength: 1 }],
  series: ["Portrait 400", { filmEmulation: "kodak_portra_400", filmEmulationStrength: 0.7 }],
  "first-edit": ["Portrait 400", { brightness: 0.3, shadows: 0.6, filmEmulation: "kodak_portra_400", filmEmulationStrength: 0.6 }],
  exposure: ["Reveal the wheel rim", { brightness: 0.5 }],
  histogram: ["Watch the pale wall", { brightness: 1.5 }],
  balance: ["Find neutral light", { temperature: 0.36 }],
  presence: ["Bring back the color", { saturation: -1 }],
  texture: ["Grain and vignette", { grain: 0.28, vignette: 0.66 }],
  glow: ["Soft bloom", { bloom: 0.7, bloomThreshold: 0.44, bloomRadius: 1.8 }],
  compare: ["Press 400", { filmEmulation: "kodak_tri_x_400", filmEmulationStrength: 1 }],
  mixer: ["Blue luminance", { hslBlueLum: -0.85 }],
  wheels: ["Cool shadows, warm highlights", { colorGrading: { ...DEFAULT_SETTINGS.colorGrading,
    shadows: { h: 0.58, s: 0.38, l: 0 }, highlights: { h: 0.09, s: 0.36, l: 0 } } }],
  curves: ["Raised midtones", { curvePoints: { ...DEFAULT_SETTINGS.curvePoints,
    master: [{ x: 0, y: 0 }, { x: 0.5, y: 0.7 }, { x: 1, y: 1 }] } }],
};

export function treatment(id: string): [string, Partial<EditorSettings>] | undefined {
  if (Object.hasOwn(examples, id)) return examples[id];
  const film = FILM_EMULATIONS.find(f => "film-" + f.id === id || (id === "films" && f.id === "kodak_portra_400"));
  if (film) return [film.name, { filmEmulation: film.id, filmEmulationStrength: 1 }];
  const effect = EFFECTS.find(e => "effect-" + e.id === id || ((id === "dither" || id === "print") && e.id === "dither") || (id === "video" && e.id === "ripple"));
  if (effect) return [effect.name, { creativeEffects: [createEffect(effect.id, id)] }];
  if (id === "effects") return ["Pixelate → Edge Glow", { creativeEffects: [createEffect("pixelate"), createEffect("edge-glow")] }];
  const look = STUDIO_LOOKS.find(l => "look-" + l.id === id || id === "studio-looks");
  if (look) return [look.name, { creativeEffects: createLookLayers(look) }];
  const recipe = PRESETS.find(r => "recipe-" + r.id === id || id === "recipes");
  if (recipe) return [recipe.name, applyRecipe(DEFAULT_SETTINGS, recipe, recipe.intensityDefault ?? 1)];
}

type Settings = Partial<EditorSettings>;
interface Knob {
  label: string;
  min: number;
  max: number;
  value: number;
  step: number;
  format: (n: number) => string;
  change: (n: number) => Settings;
  directions?: boolean;
}

const percent = (n: number) => Math.round(n * 100) + "%";
const exposure = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2);
const degrees = (n: number) => n + "°";
const whole = (n: number) => String(n);

export function controls(id: string, settings: Settings, layerIndex: number): Knob[] {
  const knobs: Knob[] = [];
  function scalar(key: keyof Settings, label: string, min = 0, max = 1, format = percent, step = 0.01) {
    const value = settings[key] ?? DEFAULT_SETTINGS[key];
    if (typeof value === "number") knobs.push({ label, min, max, value, format, step, change: n => ({ ...settings, [key]: n }) });
  }
  const layers = settings.creativeEffects;
  const layer = layers?.[layerIndex];
  const recipe = PRESETS.find(r => "recipe-" + r.id === id || id === "recipes");
  if (recipe) {
    knobs.push({ label: "Recipe intensity", value: settings.recipeIntensity ?? 1, min: 0, max: 1, step: 0.01, format: percent,
      change: n => applyRecipe(DEFAULT_SETTINGS, recipe, n) });
  } else if (layers && layer) {
    const def = EFFECT_BY_ID.get(layer.effect)!;
    for (const { key, label } of [...def.controls, { key: "opacity", label: "Opacity" } as const]) {
      if (def.palette && isDiffusionMethod(layer.dither) && (key === "angle" || key === "phase")) continue;
      const directions = layer.effect === "pixel-sort" && key === "angle";
      const [min, max, format] = key === "size" ? [1, 120, whole] as const
        : key === "angle" ? [-180, 180, degrees] as const : [0, 1, percent] as const;
      knobs.push({ label: directions ? "Direction" : label, directions, min, max, value: layer[key], format, step: max > 1 ? 1 : 0.01,
        change: n => ({ ...settings, creativeEffects: layers.map((l, i) => i === layerIndex ? { ...l, [key]: n } : l) }) });
    }
  } else {
    if (settings.brightness !== undefined) scalar("brightness", "Exposure", -2, 2, exposure, 0.05);
    if (id === "first-edit" || id === "exposure" || id === "backlight") scalar("shadows", "Shadows", -1);
    if (["backlight", "histogram", "street"].includes(id)) scalar("highlights", "Highlights", -1);
    if (settings.filmEmulation) scalar("filmEmulationStrength", "Film Amount");
    if (settings.temperature !== undefined) scalar("temperature", "Temperature", -1);
    if (id === "balance") scalar("tint", "Tint", -1);
    if (id === "presence") scalar("saturation", "Saturation", -1);
    if (id === "texture") {
      scalar("grain", "Grain", 0, 0.5, n => percent(n * 2));
      scalar("vignette", "Vignette");
    }
    if (settings.bloom !== undefined) {
      scalar("bloom", "Bloom");
      scalar("bloomThreshold", "Bloom threshold");
    }
    if (id === "mixer") scalar("hslBlueLum", "Blue luminance", -1);
    if (id === "curves" && settings.curvePoints) {
      const curve = settings.curvePoints;
      knobs.push({ label: "Middle point height", value: curve.master[1].y, min: 0, max: 1, step: 0.01, format: percent,
        change: y => ({ ...settings, curvePoints: { ...curve, master: [curve.master[0], { x: 0.5, y }, curve.master[2]] } }) });
    }
    if (id === "wheels" && settings.colorGrading) {
      const wheels = settings.colorGrading;
      for (const zone of ["shadows", "highlights"] as const) {
        knobs.push({ label: zone === "shadows" ? "Cool shadows" : "Warm highlights", value: wheels[zone].s,
          min: 0, max: 1, step: 0.01, format: percent,
          change: s => ({ ...settings, colorGrading: { ...wheels, [zone]: { ...wheels[zone], s } } }) });
      }
    }
  }
  return knobs;
}
