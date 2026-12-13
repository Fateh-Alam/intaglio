import type { EffectId } from "./catalog";
import { createEffect, NEUTRAL_TUNING, type CreativeEffect, type PhotoTuning } from "./settings";

type Dial = { label: string; min: -1 | 0; hint: string };
type StyleValues = Partial<Pick<CreativeEffect, "size" | "detail" | "angle" | "phase" | "light" | "shadow" | "tuning">>;
export type PhotoStyle = { name: string; values: StyleValues };
type Family = { dials: [Dial, Dial, Dial, Dial]; styles: PhotoStyle[] };
const bipolar = (label: string, hint: string): Dial => ({ label, min: -1, hint });
const amount = (label: string, hint: string): Dial => ({ label, min: 0, hint });
const style = (name: string, values: StyleValues): PhotoStyle => ({ name, values });
const color = bipolar("Saturation", "Pull colour back or make the remaining hues stronger.");
const brightness = bipolar("Brightness", "Move the middle tones while keeping black and white in place.");
const grain = amount("Print grain", "Add fine, fixed texture to the print.");
const tone = bipolar("Toning", "Move from cool silver to warm brown in the middle tones.");
const fade = amount("Lift blacks", "Turn deep ink into a softer charcoal.");
const vignette = amount("Darken edges", "Hold back light toward the outside of the picture.");
const edge = bipolar("Edge shading", "Reduce or deepen the shading around the corners.");

// Dial order is the xyzw order of uTuning in the corresponding shader.
// Zero is always the original response, including for pre-existing projects.
export const PHOTO_FAMILIES: Partial<Record<EffectId, Family>> = {
  bloom: {
    dials: [amount("Tight core", "Concentrate the glow closer to each light."),
      amount("Halo only", "Keep the spill around light sources and protect the bright centre."),
      amount("Protect blacks", "Keep unlit areas deep instead of filling them with haze."),
      bipolar("Tint strength", "Adjust how much of the chosen colour reaches the light.")],
    styles: [
      style("Pearl", { size: 14, detail: .52, light: "#fffaf1", tuning: [.48,.38,.27,-.3] }),
      style("Amber", { size: 39, detail: .42, light: "#ffae62", tuning: [.17,.32,.08,.92] }),
      style("Frost", { size: 64, detail: .36, light: "#9ccaff", tuning: [.05,.69,.08,.86] }),
    ],
  },
  aberration: {
    dials: [bipolar("Centre X", "Move the optical centre sideways."), bipolar("Centre Y", "Move the optical centre up or down."),
      amount("Parallel shift", "Replace lens fringing with a uniform split along the shift angle."),
      bipolar("Green shift", "Shift the green channel toward the blue or red plane.")],
    styles: [
      style("Prism", { size: 18, detail: .21, angle: 35, tuning: [.24,-.38,.18,.68] }),
      style("Offset", { size: 6, detail: .6, angle: -8, tuning: [0,0,1,-.88] }),
      style("Orbit", { size: 32, detail: .36, angle: 90, tuning: [-.22,.16,.03,.05] }),
    ],
  },
  "motion-blur": {
    dials: [bipolar("Trail bias", "Weight either end of the shutter path for a leading or trailing streak."),
      bipolar("Zoom", "Push the streak toward or away from the optical centre."),
      bipolar("Spin", "Curve the shutter path clockwise or anticlockwise."),
      amount("Keep centre sharp", "Leave a clear centre with a feathered transition. Use a mask for off-centre subjects.")],
    styles: [
      style("Pan", { size: 46, detail: .25, angle: -4, tuning: [.82,0,0,.52] }),
      style("Rush", { size: 74, detail: .37, angle: 0, tuning: [-.64,1,0,.64] }),
      style("Swirl", { size: 98, detail: .19, angle: 0, tuning: [.34,.25,1,.48] }),
    ],
  },
  glow: {
    dials: [bipolar("Soft focus", "Balance luminous light against optical softness."),
      amount("Protect shadows", "Limit diffusion to brighter areas."), amount("Restore detail", "Blend original edge detail back into the glow."), color],
    styles: [
      style("Silk", { size: 17, detail: .49, light: "#fff0e2", tuning: [.18,.42,.22,-.08] }),
      style("Haze", { size: 43, detail: .69, light: "#c7dfff", tuning: [-.26,.15,.11,-.47] }),
      style("Velvet", { size: 34, detail: .78, light: "#ffba83", tuning: [.36,.58,.48,.24] }),
    ],
  },
  retrolux: {
    dials: [bipolar("Light leak", "Turn the leak off at −100% or expose more of the edge."),
      bipolar("Dust", "Set the visibility of dust independently of scratches."),
      bipolar("Scratches", "Control the long marks on the film."), color],
    styles: [
      style("Flare", { size: 8, angle: -28, phase: .22, detail: .8, light: "#ff632f", tuning: [.65,-.74,-1,.06] }),
      style("Attic", { size: 5, angle: 167, phase: .55, detail: .85, shadow: "#652e14", tuning: [-.86,.54,.6,-.44] }),
      style("Dusk", { size: 11, angle: 91, phase: .86, detail: .71, light: "#879afa", shadow: "#283a58", tuning: [.5,-.24,-.58,-.34] }),
    ],
  },
  vintage: {
    dials: [color, bipolar("Paper tint", "Vary how strongly the paper and shadow colours replace the original hues."), edge, grain],
    styles: [
      style("Linen", { size: 61, detail: .8, shadow: "#4a3522", light: "#ffe3b7", tuning: [-.4,.46,-.55,.29] }),
      style("Teal", { size: 98, detail: .77, shadow: "#0b4653", light: "#ffddbe", tuning: [.43,-.23,.28,.2] }),
      style("Rose", { size: 55, detail: .71, shadow: "#422447", light: "#ffa997", tuning: [.06,.18,.54,.64] }),
    ],
  },
  "black-white": {
    dials: [brightness, fade, grain, tone],
    styles: [
      style("Red", { angle: 0, phase: .95, detail: .59, tuning: [-.06,0,.08,0] }),
      style("Green", { angle: 120, phase: .88, detail: .38, tuning: [.12,.23,.14,-.15] }),
      style("Blue", { angle: -120, phase: 1, detail: .52, tuning: [.07,.11,.25,.08] }),
    ],
  },
  "hdr-scape": {
    dials: [bipolar("Shadows", "Open or deepen the darker parts of a single exposure."),
      bipolar("Highlights", "Adjust bright tones separately. Clipped detail cannot be recovered."),
      bipolar("Texture", "Bring back fine texture after tone compression."), color],
    styles: [
      style("Natural", { size: 21, detail: .32, tuning: [.18,-.15,-.22,-.09] }),
      style("City", { size: 39, detail: .62, tuning: [.36,-.12,.87,-.32] }),
      style("Sky", { size: 57, detail: .42, tuning: [-.2,-.54,.35,.35] }),
    ],
  },
  drama: {
    dials: [bipolar("Structure", "Change edge contrast independently of the global curve."), brightness, vignette, color],
    styles: [
      style("Storm", { size: 43, detail: .74, tuning: [.62,-.3,.58,-.31] }),
      style("Stage", { size: 25, detail: .58, tuning: [-.46,.26,.82,.76] }),
      style("Steel", { size: 9, detail: .83, tuning: [.85,.08,.13,-1] }),
    ],
  },
  noir: {
    dials: [brightness, edge, fade, tone],
    styles: [
      style("Smoke", { size: 4, detail: .31, phase: .47, tuning: [.28,-.23,.43,.28] }),
      style("Carbon", { size: 2, detail: .89, phase: .22, tuning: [-.09,.21,0,0] }),
      style("Night", { size: 7, detail: .58, phase: .8, tuning: [.13,.64,.06,-.78] }),
    ],
  },
  grunge: {
    dials: [bipolar("Texture", "Control stain and fibre intensity without changing the tint."),
      amount("Clear centre", "Keep surface wear at the edges of the print."), color, vignette],
    styles: [
      style("Oxide", { size: 52, detail: .74, angle: -8, phase: .35, shadow: "#421b11", light: "#f68d43", tuning: [.32,.23,.07,.6] }),
      style("Slate", { size: 73, detail: .8, angle: 85, phase: .74, shadow: "#192337", light: "#acc1cb", tuning: [.16,.33,-.71,.22] }),
      style("Canvas", { size: 27, detail: .73, angle: 36, phase: .08, shadow: "#4e3c28", light: "#ffeac3", tuning: [.53,.91,-.1,.32] }),
    ],
  },
  "studio-frame": {
    dials: [amount("Corner radius", "Round the photo opening while keeping the paper square."),
      bipolar("Keyline", "Remove the ink rule at −100% or increase its weight."),
      amount("Rough edge", "Break the straight line of the inner print edge."), amount("Paper grain", "Bring out the paper surface.")],
    styles: [
      style("Gallery", { size: 39, detail: .64, light: "#faf8f2", tuning: [0,-1,0,.14] }),
      style("Slide", { size: 28, detail: .92, light: "#151613", shadow: "#dfcfa4", tuning: [.24,-.68,0,.22] }),
      style("Torn", { size: 45, detail: .42, light: "#f5e5c7", shadow: "#322115", tuning: [.08,-.6,.92,.68] }),
    ],
  },
};

export function withStyle(layer: CreativeEffect, choice: PhotoStyle): CreativeEffect {
  const initial = createEffect(layer.effect, layer.id);
  // Preserve amount, mask, user lettering, visibility and identity when auditioning.
  const { size, detail, phase, angle, light, shadow } = initial;
  return { ...layer, size, detail: layer.effect === "bloom" ? .68 : detail, phase, angle, light, shadow,
    tuning: [...NEUTRAL_TUNING], ...choice.values };
}

export function adjustDial(layer: CreativeEffect, index: number, value: number): PhotoTuning {
  const next: PhotoTuning = [...(layer.tuning ?? NEUTRAL_TUNING)];
  next[index] = value;
  return next;
}
