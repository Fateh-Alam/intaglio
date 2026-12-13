import type { EditorSettings, MaskLayer } from "../../types/editor";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { EFFECTS, type EffectId } from "../effects/catalog";
import { createEffect } from "../effects/settings";

/** Where a chapter's "Try it" button leads in the editor. */
export type IntroDestination = "develop" | "color" | "grade" | "masks" | "looks" | "optics" | "effects" | "geometry" | "studio" | "export";

export interface Pointer {
  /** Position over the photograph, 0..1, y down. */
  x: number;
  y: number;
  /** True while the person is steering; otherwise the chapter runs its own path. */
  live: boolean;
}

export interface Readout { label: string; value: string }

export interface ChapterFrame { settings: Partial<EditorSettings>; readouts: Readout[]; caption?: string }

export interface IntroChapter {
  id: string;
  number: string;
  label: string;
  title: string;
  body: string;
  gesture: string;
  capabilities: string[];
  destination?: IntroDestination;
  frame: (t: number, pointer: Pointer) => ChapterFrame;
}

const wave = (t: number, speed: number, phase = 0) => Math.sin(t * speed + phase);
const ev = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(2)} EV`;
const signed = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value * 100).toFixed(0)}`;
const degrees = (turns: number) => `${Math.round((((turns % 1) + 1) % 1) * 360)}°`;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** An idle path that wanders the frame like a hand would. */
function wander(t: number, pointer: Pointer, phase = 0): { x: number; y: number } {
  if (pointer.live) return pointer;
  return { x: 0.5 + 0.28 * wave(t, 0.41, phase) + 0.06 * wave(t, 1.3), y: 0.5 + 0.24 * wave(t, 0.29, phase + 1.7) + 0.05 * wave(t, 1.1, 2) };
}

const LENS_PLATE = "first-light-lens";
const LENS_MASK = "first-light-lens-mask";

function radialMask(id: string, x: number, y: number, radius: number, feather: number, aspect = 0.8): MaskLayer {
  return {
    id, name: "Lens", type: "radial", blendMode: "ADD", opacity: 1,
    params: { center: { x, y }, radius, radiusX: radius, radiusY: radius * aspect, angle: 0, feather, invert: false },
  };
}

export const STOCKS = FILM_EMULATIONS.filter((stock) => stock.id !== "none");

/** Effects that read clearly through a small lens, in the order the reel shows them. */
const LENS_EFFECTS: EffectId[] = (["ascii-studio", "halftone", "dither", "lego", "risograph", "pixel-art", "engraving", "led-matrix", "comic", "blueprint", "mosaic", "characters", "woodblock", "stippling", "voxel", "braille"] as EffectId[])
  .filter((id) => EFFECTS.some((effect) => effect.id === id));

export const effectAt = (index: number) => {
  const id = LENS_EFFECTS[((index % LENS_EFFECTS.length) + LENS_EFFECTS.length) % LENS_EFFECTS.length];
  return EFFECTS.find((effect) => effect.id === id)!;
};

export function buildChapters({ studio }: { studio: boolean }): IntroChapter[] {
  const chapters: IntroChapter[] = [
    {
      id: "light", number: "01", label: "Light", destination: "develop",
      title: "Shape the light itself.",
      body: "Exposure, contrast, highlights, shadows, whites and blacks work in linear light, the way a sensor counted the photons. Nothing clips that you did not ask to clip.",
      gesture: "Move across the photograph: sideways for exposure, up and down for contrast.",
      capabilities: ["Exposure ±5 EV", "Contrast", "Highlights", "Shadows", "Whites", "Blacks", "Protect highlights", "Live histogram", "RAW development", "Sensor exposure", "Develop RAW"],
      frame: (t, pointer) => {
        const exposure = pointer.live ? (pointer.x - 0.5) * 2.6 : 0.9 * wave(t, 0.55);
        const contrast = pointer.live ? (0.5 - pointer.y) * 1.1 : 0.32 * wave(t, 0.37, 1);
        const highlights = -0.45 * (0.5 + 0.5 * wave(t, 0.5));
        const shadows = 0.5 * (0.5 + 0.5 * wave(t, 0.43, 2));
        return {
          settings: { brightness: exposure, contrast, highlights, shadows, whites: 0.12 * wave(t, 0.3), blacks: -0.1, protectHighlights: true },
          readouts: [{ label: "Exposure", value: ev(exposure) }, { label: "Contrast", value: signed(contrast) }, { label: "Highlights", value: signed(highlights) }, { label: "Shadows", value: signed(shadows) }],
        };
      },
    },
    {
      id: "color", number: "02", label: "Color", destination: "color",
      title: "Every hue has a lever.",
      body: "White balance, vibrance and an eight-band color mixer move in a perceptual color space, so turning a hue never drags its brightness with it.",
      gesture: "The photograph is a color pad: sideways for temperature, up and down for tint.",
      capabilities: ["Temperature", "Tint", "Vibrance", "Saturation", "8-band color mixer", "Perceptual OKLCh math", "Skin protection"],
      frame: (t, pointer) => {
        const temperature = pointer.live ? (pointer.x - 0.5) * 2 : 0.75 * wave(t, 0.45);
        const tint = pointer.live ? (pointer.y - 0.5) * -1.6 : 0.35 * wave(t, 0.29, 1.2);
        const orange = 0.35 * wave(t, 0.6, 0.5);
        return {
          settings: { temperature, tint, vibrance: 0.35, hslOrangeHue: orange, hslRedSat: 0.3 * wave(t, 0.5, 2), hslAquaHue: 0.4 * wave(t, 0.33), hslGreenHue: 0.5 * wave(t, 0.37, 1), hslBlueLum: -0.3 },
          readouts: [{ label: "Temperature", value: signed(temperature) }, { label: "Tint", value: signed(tint) }, { label: "Orange hue", value: signed(orange) }, { label: "Vibrance", value: "+35" }],
        };
      },
    },
    {
      id: "grade", number: "03", label: "Grade", destination: "grade",
      title: "Grade like a colorist.",
      body: "Three-way color wheels, a curve per channel, film density with toe and shoulder, and a node graph you can reorder. Save a grade as a recipe or bake it into a LUT.",
      gesture: "Circle the centre of the photograph to turn the shadow hue. Highlights take the opposite color.",
      capabilities: ["Color wheels", "Balance", "RGB tone curves", "Film toe and shoulder", "Edit order", "View nodes", "Scopes", "Color looks", "Import .cube", "Export look as .cube"],
      frame: (t, pointer) => {
        const angle = pointer.live ? (Math.atan2(pointer.y - 0.5, pointer.x - 0.5) / (Math.PI * 2) + 1) % 1 : (0.55 + t * 0.035) % 1;
        const strength = pointer.live ? clamp(Math.hypot(pointer.x - 0.5, pointer.y - 0.5) * 2.2, 0.15, 0.85) : 0.5;
        const balance = 0.35 * wave(t, 0.4);
        return {
          settings: {
            colorGrading: { shadows: { h: angle, s: strength, l: -0.04 }, midtones: { h: 0, s: 0, l: 0 }, highlights: { h: (angle + 0.5) % 1, s: strength * 0.7, l: 0.03 }, balance },
            curvePoints: { ...DEFAULT_SETTINGS.curvePoints, master: [{ x: 0, y: 0.03 }, { x: 0.25, y: 0.21 }, { x: 0.75, y: 0.8 }, { x: 1, y: 0.97 }] },
            filmToeStrength: 0.35, filmShoulderStrength: 0.3,
          },
          readouts: [{ label: "Shadows", value: degrees(angle) }, { label: "Highlights", value: degrees(angle + 0.5) }, { label: "Strength", value: `${Math.round(strength * 100)}` }, { label: "Balance", value: signed(balance) }],
        };
      },
    },
    {
      id: "masks", number: "04", label: "Masks", destination: "masks",
      title: "Give an edit a boundary.",
      body: "A mask selects where an edit applies. Paint it with a brush, draw a shape, or select a range of colors or brightness. Combine masks to refine the area.",
      gesture: "Your pointer carries a window of light. Everything outside it stays dim.",
      capabilities: ["Radial", "Linear", "Brush with pressure", "Luminance range", "Color range", "Add · Subtract · Intersect", "Coverage overlay", "Object mask", "Depth mask"],
      frame: (t, pointer) => {
        // Idle, the window travels the pale wall and the chrome, where light reads clearly.
        const at = pointer.live ? pointer : { x: 0.5 + 0.3 * wave(t, 0.41) + 0.05 * wave(t, 1.3), y: 0.3 + 0.17 * wave(t, 0.29, 1.7) };
        return {
          settings: {
            brightness: -1.6, saturation: -0.6, vibrance: -0.2, contrast: -0.1,
            adjustmentLayers: [{ id: "first-light-window", name: "Window of light", maskIds: ["first-light-window-mask"], opacity: 1, blendMode: "normal", params: { brightness: 1.75, shadows: 0.5, temperature: 0.4, vibrance: 0.5, saturation: 0.75, contrast: 0.2 } }],
            masks: [radialMask("first-light-window-mask", at.x, at.y, 0.24, 0.45)],
          },
          readouts: [{ label: "Mask", value: "Radial" }, { label: "Centre", value: `${Math.round(at.x * 100)}, ${Math.round(at.y * 100)}` }, { label: "Inside", value: "+1.75 EV" }, { label: "Outside", value: "−1.60 EV" }],
        };
      },
    },
    {
      id: "film", number: "05", label: "Film", destination: "looks",
      title: `${STOCKS.length} film stocks, modeled.`,
      body: "Each stock carries its own color response, density curve and grain. Halation blooms red around bright edges the way it does when light scatters through film.",
      gesture: "Move sideways to scrub through every stock.",
      capabilities: [`${STOCKS.length} film looks`, "Grain by tone", "Halation", "Bloom", "Film amount", "Border opacity", ...(studio ? ["Your own film stocks"] : [])],
      frame: (t, pointer) => {
        const index = pointer.live ? Math.min(STOCKS.length - 1, Math.floor(pointer.x * STOCKS.length)) : Math.floor(t / 1.7) % STOCKS.length;
        const stock = STOCKS[index];
        return {
          settings: { filmEmulation: stock.id, filmEmulationStrength: 1, grain: 0.12, halation: 0.55, halationThreshold: 0.62, halationRadius: 1.3, bloom: 0.18 },
          readouts: [{ label: "Stock", value: stock.name }, { label: "Family", value: stock.category }, { label: "Halation", value: "55" }, { label: "Grain", value: "12" }],
          caption: stock.name,
        };
      },
    },
    {
      id: "optics", number: "06", label: "Optics", destination: "optics",
      title: "Light you can place.",
      body: "A directional light rakes across surfaces with shine and rim glow. Add anamorphic streaks, color fringing and a vignette that falls off like real glass.",
      gesture: "The light follows your pointer.",
      capabilities: ["Directional light", "Shine and rim", "Anamorphic streaks", "Color fringing", "Lens distortion", "Vignette", "Bloom"],
      frame: (t, pointer) => {
        const at = wander(t, pointer, 0.8);
        return {
          settings: { godLightStrength: 1, godLightX: at.x, godLightY: 1 - at.y, godLightSpecular: 1, godLightRim: 1, godLightFalloff: 2.2, anamorphicStreaks: 0.6, aberration: 0.006, vignette: 0.45, bloom: 0.3, bloomThreshold: 0.6, brightness: -0.75, contrast: 0.15 },
          readouts: [{ label: "Light", value: `${Math.round(at.x * 100)}, ${Math.round(at.y * 100)}` }, { label: "Shine", value: "100" }, { label: "Rim", value: "100" }, { label: "Streaks", value: "60" }],
        };
      },
    },
    {
      id: "effects", number: "07", label: "Effects", destination: "effects",
      title: `${EFFECTS.length} ways to remake a frame.`,
      body: "ASCII, halftone, dither, risograph, LEGO, glass, glitch and more, each tunable, stackable and confined to a mask if you like. Here, one sits inside a lens.",
      gesture: "Move the lens. Click to change the effect.",
      capabilities: [`${EFFECTS.length} creative effects`, "Photography styles", "Fine tune", "Stackable", "Masked effects", "Custom palettes", "Animated phase", "Video export"],
      frame: (t, pointer) => {
        const at = wander(t, pointer, 2.1);
        const effect = effectAt(Math.floor(t / 1.9));
        return {
          settings: {
            adjustmentLayers: [{ id: LENS_PLATE, name: "Lens", maskIds: [LENS_MASK], opacity: 1, blendMode: "normal", params: {} }],
            masks: [radialMask(LENS_MASK, at.x, at.y, 0.24, 0.12)],
            creativeEffects: [{ ...createEffect(effect.id, "first-light-effect"), maskPlateId: LENS_PLATE }],
          },
          readouts: [{ label: "Effect", value: effect.name }, { label: "Group", value: effect.group }, { label: "Masked", value: "Radial lens" }, { label: "Lens", value: `${Math.round(at.x * 100)}, ${Math.round(at.y * 100)}` }],
          caption: effect.name,
        };
      },
    },
    {
      id: "geometry", number: "08", label: "Detail", destination: "geometry",
      title: "Straighten, correct, sharpen.",
      body: "Rotate and keystone with live guides, correct lens distortion, then bring out texture with clarity, dehaze and sharpening, inspected at a true one-to-one loupe.",
      gesture: "Sideways rotates. Up and down corrects vertical perspective.",
      capabilities: ["Crop and aspect", "Straighten", "Keystone", "Lens correction", "Clarity", "Dehaze", "Sharpening", "1:1 loupe", "Photo tools"],
      frame: (t, pointer) => {
        const rotate = pointer.live ? (pointer.x - 0.5) * 20 : 7 * wave(t, 0.4);
        const keystoneV = pointer.live ? (pointer.y - 0.5) * 0.3 : 0.08 * wave(t, 0.31, 1);
        const clarity = 0.35 + 0.3 * wave(t, 0.5, 2);
        return {
          settings: { rotate, keystoneV, zoom: 1.25, structure: clarity, sharpness: 0.45, dehaze: 0.2 },
          readouts: [{ label: "Rotate", value: `${rotate.toFixed(1)}°` }, { label: "Vertical", value: signed(keystoneV) }, { label: "Clarity", value: signed(clarity) }, { label: "Sharpen", value: "45" }],
        };
      },
    },
  ];
  if (studio) chapters.push({
    id: "studio", number: "09", label: "Studio", destination: "studio",
    title: "Make a still move.",
    body: "Paint motion into water and sky, blend a second exposure through a mask, and build film stocks you can reuse. Export any of it as an MP4 loop.",
    gesture: "Open Studio from the toolbar once you are in.",
    capabilities: ["Motion Prints", "Double Exposure", "Nine blend modes", "Film Stock builder", "MP4 loops"],
    frame: (t) => ({
      settings: { filmEmulation: STOCKS[3]?.id ?? "none", filmEmulationStrength: 0.8, halation: 0.4, grain: 0.1, brightness: 0.1 * wave(t, 0.6) },
      readouts: [{ label: "Studio", value: "Motion · Exposure · Stock" }],
    }),
  });
  chapters.push({
    id: "deliver", number: studio ? "10" : "09", label: "Deliver", destination: "export",
    title: "All of it, on this device.",
    body: "Every frame you just watched was rendered here, live, by the same engine that exports your photographs. Nothing was uploaded, and it all works offline.",
    gesture: "Begin with your own photograph, or the one you just met.",
    capabilities: ["JPEG · PNG · WebP", "Preview export", "Save this file", "Batch export", ".silvergrain projects", ".slvr recipes", "Snapshots and versions", "Works offline", "No account"],
    frame: (t) => ({
      settings: { brightness: 0.15, contrast: 0.18, highlights: -0.3, shadows: 0.25, vibrance: 0.25, filmEmulation: STOCKS[0]?.id ?? "none", filmEmulationStrength: 0.55, grain: 0.06, halation: 0.25, vignette: 0.25 + 0.04 * wave(t, 0.5) },
      readouts: [],
    }),
  });
  return chapters;
}
