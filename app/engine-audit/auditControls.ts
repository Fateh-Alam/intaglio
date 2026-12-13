import type { EditorSettings } from "../types/editor";
import { DEFAULT_SETTINGS } from "../editor/pageTypes";
import { EFFECTS } from "../editor/effects/catalog";
import { adjustDial, PHOTO_FAMILIES } from "../editor/effects/photography";
import { createEffect } from "../editor/effects/settings";
import { FILM_EMULATIONS } from "../lib/filmEmulations";

/** What a control is expected to do to the audit chart when its value rises. */
export type Expectation =
  | "luma+" | "luma-" | "chroma+" | "warm+" | "magenta+"
  | "detail" | "geometry" | "glow" | "look" | "free";

export interface AuditControl {
  id: string;
  group: string;
  label: string;
  min: number;
  max: number;
  initial: number;
  expect: Expectation;
  /** Should neutral greys stay neutral at every value? */
  keepsGreysNeutral?: boolean;
  /** False when the initial value is not meant to be a no-op (a parent control is on). */
  neutralAtInitial?: boolean;
  patch: (value: number) => Partial<EditorSettings>;
}

const slider = (group: string, key: keyof EditorSettings, label: string, min: number, max: number, expect: Expectation, keepsGreysNeutral = false): AuditControl => ({
  id: String(key), group, label, min, max, initial: Number(DEFAULT_SETTINGS[key] ?? 0), expect, keepsGreysNeutral,
  patch: (value) => ({ [key]: value } as Partial<EditorSettings>),
});

const BANDS = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"] as const;
const ZONES = ["shadows", "midtones", "highlights"] as const;

function gradePatch(zone: (typeof ZONES)[number], change: Partial<{ h: number; s: number; l: number }>, base = { h: 0.08, s: 0, l: 0 }): Partial<EditorSettings> {
  const grading = structuredClone(DEFAULT_SETTINGS.colorGrading);
  grading[zone] = { ...grading[zone], ...base, ...change };
  return { colorGrading: grading };
}

export function auditControls(): AuditControl[] {
  const controls: AuditControl[] = [
    slider("Light", "brightness", "Exposure", -5, 5, "luma+", true),
    slider("Light", "contrast", "Contrast", -1, 1, "free", true),
    slider("Light", "highlights", "Highlights", -1, 1, "luma+", true),
    slider("Light", "shadows", "Shadows", -1, 1, "luma+", true),
    slider("Light", "whites", "Whites", -1, 1, "luma+", true),
    slider("Light", "blacks", "Blacks", -1, 1, "luma+", true),
    slider("White balance", "temperature", "Temperature", -1, 1, "warm+"),
    slider("White balance", "tint", "Tint", -1, 1, "magenta+"),
    slider("Presence", "structure", "Clarity", -1, 1, "detail", true),
    slider("Presence", "dehaze", "Dehaze", -1, 1, "free"),
    slider("Presence", "vibrance", "Vibrance", -1, 1, "chroma+", true),
    slider("Presence", "saturation", "Saturation", -1, 1, "chroma+", true),
    slider("Detail", "noiseReduction", "Noise reduction", 0, 1, "free", true),
    slider("Detail", "sharpness", "Sharpening", 0, 1, "detail", true),
    slider("Film physics", "filmToeStrength", "Toe", 0, 1, "luma+", true),
    slider("Film physics", "filmShoulderStrength", "Shoulder", 0, 1, "luma-", true),
    slider("Film physics", "filmGamma", "Density", 0.5, 1.5, "luma-", true),
    slider("Film physics", "colorCrossover", "Color crossover", 0, 1, "free"),
    slider("Film physics", "lumaDesat", "Tonal desaturation", 0, 1, "free", true),
    slider("Optics", "vignette", "Vignette", 0, 1, "luma-", true),
    slider("Optics", "grain", "Grain", 0, 0.5, "detail"),
    slider("Optics", "aberration", "Color fringing", 0, 0.02, "free"),
    slider("Optics", "halation", "Halation", 0, 2, "glow"),
    slider("Optics", "bloom", "Bloom", 0, 1, "glow"),
    slider("Optics", "anamorphicStreaks", "Anamorphic streaks", 0, 1, "glow"),
    slider("Light rays", "godLightStrength", "Directional light", 0, 1, "luma+"),
    slider("Geometry", "lensDistortion", "Distortion", -0.5, 0.5, "geometry", true),
    slider("Geometry", "keystoneH", "Keystone horizontal", -0.5, 0.5, "geometry", true),
    slider("Geometry", "keystoneV", "Keystone vertical", -0.5, 0.5, "geometry", true),
    slider("Geometry", "anamorphicDistortion", "Anamorphic squeeze", 0, 1, "geometry", true),
    slider("Geometry", "rotate", "Rotate", -45, 45, "geometry", true),
    slider("Geometry", "zoom", "Scale", 1, 3, "geometry", true),
  ];

  // Dependent sliders are audited with their parent switched on.
  const withParent = (control: AuditControl, parent: Partial<EditorSettings>): AuditControl => ({ ...control, neutralAtInitial: false, patch: (value) => ({ ...parent, ...control.patch(value) }) });
  controls.push(
    withParent(slider("Optics", "filmBorderStrength", "Border opacity", 0, 1, "free"), { filmBorder: true }),
    withParent(slider("Optics", "halationThreshold", "Halation threshold", 0, 1, "free"), { halation: 1 }),
    withParent(slider("Optics", "halationRadius", "Halation spread", 0, 3, "free"), { halation: 1 }),
    withParent(slider("Optics", "bloomThreshold", "Bloom threshold", 0, 1, "free"), { bloom: 0.8 }),
    withParent(slider("Optics", "bloomRadius", "Bloom spread", 0, 3, "free"), { bloom: 0.8 }),
    withParent(slider("Light rays", "godLightX", "Light position X", 0, 1, "free"), { godLightStrength: 0.8 }),
    withParent(slider("Light rays", "godLightY", "Light position Y", 0, 1, "free"), { godLightStrength: 0.8 }),
    withParent(slider("Light rays", "godLightSpecular", "Shine", 0, 1, "free"), { godLightStrength: 0.8 }),
    withParent(slider("Light rays", "godLightRim", "Rim glow", 0, 1, "free"), { godLightStrength: 0.8 }),
    withParent(slider("Light rays", "godLightFalloff", "Falloff", 0, 3, "free"), { godLightStrength: 0.8 }),
  );

  for (const band of BANDS) {
    controls.push(slider("Color mixer", `hsl${band}Hue` as keyof EditorSettings, `${band} hue`, -1, 1, "free"));
    controls.push(slider("Color mixer", `hsl${band}Sat` as keyof EditorSettings, `${band} saturation`, -1, 1, "chroma+", true));
    controls.push(slider("Color mixer", `hsl${band}Lum` as keyof EditorSettings, `${band} luminance`, -1, 1, "luma+", true));
  }
  controls.push(withParent(slider("Color mixer", "skinProtect", "Skin protection", 0, 1, "free", true), { hslOrangeSat: 1, hslRedHue: 0.5 }));

  for (const zone of ZONES) {
    const name = zone[0].toUpperCase() + zone.slice(1);
    controls.push({ id: `grade.${zone}.s`, group: "Color grading", label: `${name} color strength`, min: 0, max: 1, initial: 0, expect: "free", patch: (s) => gradePatch(zone, { s }) });
    controls.push({ id: `grade.${zone}.h`, group: "Color grading", label: `${name} hue (at 60%)`, neutralAtInitial: false, min: 0, max: 1, initial: 0.08, expect: "free", patch: (h) => gradePatch(zone, { h, s: 0.6 }) });
    controls.push({ id: `grade.${zone}.l`, group: "Color grading", label: `${name} luminance`, min: -1, max: 1, initial: 0, expect: "luma+", keepsGreysNeutral: true, patch: (l) => gradePatch(zone, { l }) });
  }
  controls.push({
    id: "grade.balance", group: "Color grading", label: "Balance", neutralAtInitial: false, min: -1, max: 1, initial: 0, expect: "free",
    patch: (balance) => ({ colorGrading: { shadows: { h: 0.6, s: 0.6, l: 0 }, midtones: { h: 0, s: 0, l: 0 }, highlights: { h: 0.1, s: 0.6, l: 0 }, balance } }),
  });

  for (const film of FILM_EMULATIONS.filter((entry) => entry.id !== "none")) {
    controls.push({ id: `film.${film.id}`, group: "Film stocks", label: film.name, min: 0, max: 1, initial: 0, expect: "look", patch: (filmEmulationStrength) => ({ filmEmulation: film.id, filmEmulationStrength }) });
  }

  for (const effect of EFFECTS) {
    controls.push({ id: `fx.${effect.id}.opacity`, group: `Effects · ${effect.group}`, label: `${effect.name} amount`, min: 0, max: 1, initial: 0, expect: "look", patch: (opacity) => ({ creativeEffects: [{ ...createEffect(effect.id, "audit"), opacity }] }) });
    PHOTO_FAMILIES[effect.id]?.dials.forEach(({ label, min }, index) => {
      const layer = createEffect(effect.id, "audit");
      controls.push({ id: `fx.${effect.id}.tuning.${index}`, group: "Effects · Photography",
        label: `${effect.name} · ${label}`, neutralAtInitial: false, min, max: 1, initial: 0, expect: "free",
        patch: value => ({ creativeEffects: [{ ...layer, tuning: adjustDial(layer, index, value) }] }) });
    });
    for (const control of effect.controls) {
      const min = control.key === "size" ? 1 : control.key === "angle" ? -180 : 0;
      const max = control.key === "size" ? 120 : control.key === "angle" ? 180 : 1;
      controls.push({ id: `fx.${effect.id}.${control.key}`, group: `Effects · ${effect.group}`, label: `${effect.name} · ${control.label}`, neutralAtInitial: false, min, max, initial: control.initial, expect: "free", patch: (value) => ({ creativeEffects: [{ ...createEffect(effect.id, "audit"), [control.key]: value }] }) });
    }
  }
  return controls;
}
