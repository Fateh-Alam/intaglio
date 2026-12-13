import { posterGrade } from "./looks";
import { parseCubeLUT } from "../../utils/lutParser";
import type { BrushStroke, EditorSettings, MaskLayer } from "../../types/editor";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { EFFECT_BY_ID, type EffectId } from "../effects/catalog";
import { createEffect } from "../effects/settings";
import { STUDIO_LOOKS } from "../effects/studioLooks";
import { PRESETS } from "../../lib/presets";
import { applyRecipe } from "../../lib/recipeEngine";
import { DEFAULT_SETTINGS } from "../pageTypes";

type Shot = Partial<EditorSettings>;
const stocks = FILM_EMULATIONS.filter(stock => stock.id !== "none");
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const ease = (t: number) => t * t * (3 - 2 * t);

function stockShot(id: string, p: number): Shot {
  return {
    filmEmulation: id, filmEmulationStrength: 0.28 + 0.72 * p,
    brightness: 0.24, shadows: 0.12, grain: 0.012 * p, vignette: 0.22 * p,
  };
}

function effectShot(id: EffectId, p: number): Shot {
  const definition = EFFECT_BY_ID.get(id);
  if (!definition) return {};
  const layer = createEffect(id, "first-light-effect");
  // Move the control the photographer would use. Keep glyph baselines fixed
  // during the phase sweep and avoid resizing the CPU dither grid mid-shot.
  for (const { key, initial } of definition.controls) {
    if (key === "phase") layer.phase = p;
    if (key === "detail") layer.detail = clamp(initial * (0.62 + 0.62 * p));
    if (key === "angle") layer.angle = initial + 24 * (p - 0.5);
    if (key === "size" && !definition.glyphs && !definition.palette) {
      layer.size = Math.max(1, Math.min(120, initial * (1.3 - 0.46 * p)));
    }
  }
  if (id === "dither") {
    layer.palette = "riso";
    layer.dither = "bayer8";
    layer.size = 4;
  }
  if (id === "ascii-studio") {
    layer.glyphs = " .:+*#%@";
    layer.light = "#ffb651";
    layer.shadow = "#120c18";
    layer.size = 10;
    return { brightness: 0.52 + 0.4 * p, shadows: 0.55, contrast: 0.14, creativeEffects: [layer] };
  }
  return { brightness: 0.12 + 0.38 * p, shadows: 0.16, vibrance: 0.25, creativeEffects: [layer] };
}

function windowOfLight(p: number, stacked: boolean): Shot {
  // Follow the Firebird from the front bumper over the badge to the wheel.
  const x = 0.11 + 0.68 * p;
  const y = 0.58 - 0.14 * Math.sin(Math.PI * p) + 0.05 * p;
  const radius = 0.21 + 0.06 * Math.sin(Math.PI * p);
  const lens: MaskLayer = {
    id: "window", name: "Window", type: "radial", blendMode: "ADD", opacity: 1,
    params: { center: { x, y }, radius, radiusX: radius, radiusY: radius, angle: 0, feather: stacked ? 0.05 : 0.49, invert: false },
  };
  const plate = { id: "lens", name: "Lens", opacity: 1, blendMode: "normal" } as const;
  if (stacked) return {
    brightness: 0.35, masks: [lens], adjustmentLayers: [{ ...plate, maskIds: [lens.id], params: {} }],
    creativeEffects: [
      { ...createEffect("cyanotype", "blue"), opacity: 0.78 },
      { ...createEffect("halftone", "ink"), size: 14, angle: 20 + 25 * p, maskPlateId: plate.id, light: "#ffdc85", shadow: "#63191a" },
    ],
  };
  return {
    brightness: -1.65, saturation: -0.55, temperature: -0.72, masks: [lens],
    adjustmentLayers: [{
      ...plate, maskIds: [lens.id],
      params: { brightness: 2.45, shadows: 0.45, temperature: 0.95, vibrance: 0.62, saturation: 0.8, contrast: 0.14 },
    }],
  };
}

// Precompute the pressure path once so the renderer can append brush strokes
// without rasterising the entire mask again at each frame.
const paint: BrushStroke[] = Array.from({ length: 70 }, (_, i) => {
  const u = Math.min(i, 55) / 55;
  const erase = i >= 56;
  return {
    id: "stroke-" + i, mode: erase ? "erase" : "paint", size: erase ? 0.56 : 1,
    feather: 0.6, flow: 0.9, opacity: 1,
    points: [erase
      ? { x: 0.37 + (i - 56) * 0.024, y: 0.495, pressure: 1, t: i }
      : { x: 0.045 + 0.91 * u, y: 0.58 - 0.14 * Math.sin(2 * u), pressure: 0.55 + 0.45 * Math.sin(Math.PI * u), t: i }],
  };
});

// Reusing the arrays lets the graph keep its brush texture between ripple
// frames. Only actual ink changes should invalidate the full 1536px canvas.
const strokesByLength = paint.map((_, i) => paint.slice(0, i + 1));

function brushShot(p: number, motion: boolean): Shot {
  const strokes = strokesByLength[motion ? 55 : Math.floor(p * (paint.length - 1))];
  return {
    brightness: motion ? 0.32 : -1.04, saturation: motion ? 0.42 : -0.55,
    masks: [{ id: "path", name: "Paint", type: "brush", opacity: 1, blendMode: "ADD", params: { strokes } }],
    adjustmentLayers: [{
      id: "paint", name: "Paint", maskIds: ["path"], opacity: 1, blendMode: "normal",
      params: motion ? {} : { brightness: 2.4, shadows: 0.35, temperature: 0.64, vibrance: 0.95 },
    }],
    creativeEffects: motion ? [{
      ...createEffect("ripple", "motion-first-light"), maskPlateId: "paint", phase: p, size: 53, detail: 0.89,
    }] : [],
  };
}

export const exposureId = "first-light-aurora";

// A compact, authored .cube. Red varies fastest. Deep blue shadows pass
// through cyan mids to warm paper white.
export const printLut = parseCubeLUT(`TITLE "First Light"
LUT_3D_SIZE 2
0.04 0.07 0.18
0.96 0.21 0.08
0.00 0.66 0.47
1.00 0.72 0.20
0.00 0.12 0.63
0.88 0.33 0.75
0.12 0.84 0.93
1.00 0.90 0.69`);

/** Each shot starts from a clean document. t is local to this cut, in [0, 1]. */
export function shotSettings(id: string, t: number): Partial<EditorSettings> {
  const p = ease(clamp(t));
  const sweep = p * 2 - 1;
  const arc = Math.sin(Math.PI * p);
  if (id.startsWith("fx:")) return effectShot(id.slice(3) as EffectId, p);
  if (id.startsWith("preset:")) {
    const recipe = PRESETS.find(candidate => candidate.id === id.slice(7));
    return recipe ? applyRecipe(DEFAULT_SETTINGS, recipe, (recipe.intensityDefault ?? 1) * (0.56 + 0.44 * p)) : {};
  }
  if (id.startsWith("studio:")) {
    const look = STUDIO_LOOKS.find(candidate => candidate.id === id.slice(7));
    if (!look) return {};
    // Stable IDs while the layer stack fades in. At full strength these are
    // the same defaults and overrides as createLookLayers in Studio.
    return {
      creativeEffects: look.layers.map(([effect, overrides], index) => ({
        ...createEffect(effect, "first-light-" + index), ...overrides,
        opacity: (overrides?.opacity ?? 1) * (0.49 + 0.51 * p),
      })),
    };
  }
  if (id.startsWith("stock:")) {
    const stock = stocks.find(s => s.id === id.slice(6));
    return stock ? stockShot(stock.id, p) : {};
  }

  switch (id) {
    case "halo": return {
      brightness: 0.14, contrast: 0.23, halation: p, halationThreshold: 0.81 - 0.24 * p,
      halationRadius: 1.2 + 2.5 * p,
    };
    case "math": return { ...shotSettings("develop", 1), brightness: ease(clamp(t / .32)) };
    case "recipe": {
      const recipe = PRESETS.find(item => item.id === "cinematic-teal-orange");
      return recipe ? applyRecipe(DEFAULT_SETTINGS, recipe, p) : {};
    }
    case "grunge": {
      const effect = EFFECT_BY_ID.get("grunge" as EffectId);
      return effect ? { creativeEffects: [{ ...createEffect(effect.id, "grunge"), detail: p }] }
        : { contrast: 0.24 * p, grain: 0.034 * p, shadows: 0.29, temperature: 0.43 * p };
    }
    case "range": return {
      masks: [
        { id: "wall", name: "Warm plaster", type: "colorRange", blendMode: "ADD", opacity: 1,
          params: { colorSpace: "oklch", targetHue: 0.214, hueWidth: 0.15, targetChroma: 0, chromaRange: 1 } },
        { id: "sun", name: "Sunlight", type: "luminosity", blendMode: "INTERSECT", opacity: 1,
          params: { colorSpace: "oklab", target: 0.92, range: 0.31 - p * 0.21, feather: 0.14 } },
      ],
      adjustmentLayers: [{
        id: "plaster", name: "Sunlit wall", maskIds: ["wall","sun"], opacity: 1, blendMode: "normal",
        params: { temperature: 0.9 * p, brightness: -0.64 * p, tint: 0.8 * p, saturation: 0.7 * p },
      }],
    };
    case "brush": return brushShot(p, false);
    case "motion": return brushShot(p, true);
    case "exposure": return {
      brightness: -0.54, temperature: 0.57, contrast: 0.12,
      secondExposure: {
        assetId: exposureId, name: "Aurora", x: -0.16 + 0.32 * p, y: 0, scale: 1.18, angle: 0,
        blend: "screen", opacity: 0.12 + 0.88 * p, maskPlateId: null, luminance: -1, feather: 0.18,
      },
    };
    case "stock": return {
      grain: 0.037, halation: 0.68, halationRadius: 1.8, halationThreshold: 0.66,
      filmStock: { name: "First Light", shadowGrain: 0.1 + 0.5 * p, highlightGrain: 0.83 - 0.74 * p,
        haloColor: p < 0.5 ? "#70bfff" : "#ff601c", exposureShift: sweep },
    };
    case "lut": return { brightness: 0.17, lutTexture: printLut, lutStrength: p };
    case "workspace": return { shadows: 0.27 };
    case "proofs": return { ...posterGrade, brightness: posterGrade.brightness + [-0.3, -0.15, 0, 0.15, 0.3][Math.min(4, Math.floor(clamp(t) * 5))] };
    case "history": return {
      ...posterGrade, brightness: posterGrade.brightness + 0.34 * arc, saturation: -arc, contrast: 0.32 * arc, shadows: 0.25 * arc, grain: 0.014 * arc,
    };
    case "vector": return { saturation: -1 + 1.9 * p, temperature: 0.72 * sweep, vibrance: 0.56 * p };
    case "layout": return { ...shotSettings("grade", t), filmEmulation: "kodak_gold_200", filmEmulationStrength: p };
    case "video": return { brightness: 0.18, creativeEffects: [
      { ...createEffect("ripple", "ripple"), size: 42, detail: 0.33, phase: p },
      { ...createEffect("film-dust", "dust"), phase: p, opacity: 0.53 },
    ] };
    case "titles":
    case "watermark":
    case "draft":
    case "batch":
    case "export": return posterGrade;
    case "raw": return { brightness: 0.15 * p, shadows: 0.35 * p, highlights: -0.23 * p };
    case "develop": return {
      brightness: -1.15 * (1 - p), contrast: 0.19 * p, highlights: -0.32 * p,
      shadows: 0.32 * p, whites: 0.09 * p, blacks: -0.12 * p, protectHighlights: true,
    };
    case "mixer": return {
      brightness: 0.21, shadows: 0.25, vibrance: 0.7, temperature: 0.62 * sweep, tint: -0.3 * arc,
      hslOrangeHue: -0.93 * sweep, hslOrangeSat: 0.54, hslYellowHue: -0.75 * sweep,
      hslGreenHue: 0.74 * sweep, hslAquaHue: 0.97 * sweep, hslAquaSat: 0.74,
      hslBlueLum: 0.27 * arc, hslRedSat: 0.52,
    };
    case "grade": {
      const angle = 0.8 - 0.36 * p;
      return {
        contrast: 0.13, brightness: 0.22, filmToeStrength: 0.5, filmShoulderStrength: 0.22,
        colorGrading: {
          shadows: { h: angle, s: 0.36, l: 0.07 },
          midtones: { h: angle - 0.03, s: 0.18, l: 0.02 },
          highlights: { h: (angle + 0.5) % 1, s: 0.61, l: 0.07 },
          balance: 0.46 * sweep,
        },
      };
    }
    case "masks": return windowOfLight(p, false);
    case "stack": return windowOfLight(p, true);
    case "film": {
      const stock = ["cinestill_800t", "kodak_tri_x_400", "kodak_gold_200"][Math.min(2, Math.floor(clamp(t) * 3))];
      return stockShot(stock, 1);
    }
    case "optics": return {
      brightness: -0.96, contrast: 0.12, vignette: 0.44, aberration: 0.004 * arc,
      godLightStrength: 1, godLightX: 0.06 + 0.88 * p, godLightY: 0.34 + 0.24 * arc,
      godLightColorG: 0.76, godLightColorB: 0.48, godLightSpecular: 1, godLightRim: 1,
      godLightFalloff: 2.8, anamorphicStreaks: 0.48 * arc,
    };
    case "detail": {
      // A 4:5 crop on the badge reveals high-frequency detail at preview sizes.
      const size = 1 - 0.40 * p;
      return {
        crop: { x: 0.61 * (1 - size), y: 0.44 * (1 - size), width: size, height: size },
        brightness: 0.3, shadows: 0.28, structure: 0.22 * p, sharpness: 0.30 * p, dehaze: 0.16 * p - 0.08,
      };
    }
    case "geometry": return {
      rotate: -11 * (1 - p), keystoneV: 0.13 * (1 - p), keystoneH: -0.06 * (1 - p),
      lensDistortion: -0.28 * (1 - p), zoom: 1 + 0.38 * (1 - p), brightness: 0.24,
    };
    case "grain": return {
      grain: 0.012 + 0.042 * p, brightness: 0.18, shadows: 0.14,
      filmStock: { name: "First Light", shadowGrain: 0.76, highlightGrain: 0.18, haloColor: "#ff6024", exposureShift: sweep * 0.56 },
    };
    case "monochrome": return {
      brightness: 0.18, saturation: 0.6 - 1.6 * p, contrast: 0.38 * p, shadows: 0.3 * p,
      highlights: -0.15, protectHighlights: true, blacks: -0.08, structure: 0.46 * p, grain: 0.012 * p,
    };
    case "curves": return {
      curvePoints: {
        master: [{ x: 0, y: 0.06 * p }, { x: 0.24, y: 0.24 - 0.08 * p }, { x: 0.68, y: 0.68 + 0.14 * p }, { x: 1, y: 1 }],
        red: [{ x: 0, y: 0 }, { x: 0.53, y: 0.53 + 0.14 * sweep }, { x: 1, y: 1 }],
        green: [{ x: 0, y: 0 }, { x: 0.35, y: 0.35 + 0.04 * arc }, { x: 1, y: 1 }],
        blue: [{ x: 0, y: 0.09 * p }, { x: 0.76, y: 0.76 - 0.16 * sweep }, { x: 1, y: 1 }],
      },
    };
    case "tone": return {
      brightness: 0.42, contrast: 0.25, filmGamma: 1.25 - 0.43 * p,
      filmToeStrength: 0.8 * p, filmToeLength: 0.13, filmShoulderStrength: 0.95 * p,
      filmShoulderLength: 1.25, colorCrossover: 0.29 * p, lumaDesat: 0.68 * p,
    };
    case "glow": return {
      brightness: -0.22, contrast: 0.12, vignette: 0.28,
      bloom: 0.56 * p, bloomThreshold: 0.87 - 0.28 * p, bloomRadius: 1.1 + 1.7 * p,
    };
    case "split": {
      // A narrow linear mask wipes the monochrome plate across the warm print.
      const x = 0.04 + p * 0.92;
      return {
        brightness: 0.28, temperature: 0.76, vibrance: 0.55,
        masks: [{
          id: "edge", name: "Edge", type: "linear", blendMode: "ADD", opacity: 1,
          params: { start: { x: x - 0.005, y: 0.5 }, end: { x: x + 0.005, y: 0.5 }, angle: 0, position: x, feather: 0.01, invert: false },
        }],
        adjustmentLayers: [{
          id: "silver", name: "Silver", maskIds: ["edge"], opacity: 1, blendMode: "normal",
          params: { saturation: -1, contrast: 0.39, shadows: 0.21, protectHighlights: true },
        }],
      };
    }
    default: return {};
  }
}
