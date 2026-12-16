import { EFFECTS, EFFECT_BY_ID, type EffectDefinition } from "../editor/effects/catalog";
import { STUDIO_LOOKS } from "../editor/effects/studioLooks";
import { FILM_EMULATIONS } from "../lib/filmEmulations";
import { PRESETS } from "../lib/presets";
import { lessons, type Lesson } from "./lessons";
import { effectNotes } from "./effectNotes";

const recipeAdvice: Record<string, string> = {
  "intaglio-poster": "Crop to 4:5 first. Watch where the film border meets your subject, then add a title with breathing room inside the border.",
  "kodak-portra-400": "Look at a cheek beside a white shirt. If warmth works for the skin but colors the shirt too strongly, lower Temperature a little.",
  "cinematic-teal-orange": "Compare the cool shadows with a face lit from the side. Reduce the tint in the Shadows wheel if dark hair turns too blue.",
  "fuji-superia-400": "Try this on a sunny street. Compare the greens and any pale walls, then move Tint back toward green if the walls look pink.",
  "bleach-bypass": "Watch folds in dark clothes. Lift Shadows if they merge into one patch. Keep Saturation low for the washed-out color of this process.",
  "ilford-hp5": "Look for a bright subject against a dark background. Check grain at 100% and lower Contrast if you lose separation in the shadows.",
  "cinestill-800t": "Try a lit sign at night. If a red glow covers the lettering, lower Halation before adjusting the cooler background.",
};

function effectLesson(effect: EffectDefinition): Lesson {
  const { id, group, controls, glyphs, colors, colorSlots, palette } = effect;
  const names = controls.map(control => id === "pixel-sort" && control.key === "angle" ? "Direction" : control.label);
  const steps = [
    "Open Effects on the left, choose Individual effects and search for " + effect.name + ". Hover to preview and click to add it.",
    "Expand " + effect.name + " in Applied effects. Try " + names[0] + " first. " + effectNotes[id],
  ];
  if (colors) {
    const swatches = Object.values(colorSlots ?? { shadow: "Color 1", light: "Color 2" });
    steps.push("Click " + swatches.join(" and ") + " to change the palette. Compare a light area and a shadow after each change.");
  }
  if (glyphs) steps.push(id === "studio-frame" || id === "stamp-ink"
    ? "Replace the Caption with a short word and check it at Fit. Use Text instead if you need a separately movable title."
    : "Try a Character ramp from a space through dots to solid blocks. Invert tone mapping switches which marks fill the light and dark areas.");
  if (palette) steps.push("Choose a Dither method and Palette. Try Custom for your own colors. Diffusion methods hide Angle and Phase. Use a Bayer pattern to try both.");
  if (names.includes("Phase")) steps.push("Drag Phase to explore positions or choose Play effect. Freeze frame keeps a moment for a still. For a loop use File → Export video.");
  steps.push("Toggle the layer’s eye to compare. Lower Opacity to blend back some of the original. Check at 100% and again at the size you plan to share.");
  return {
    id: "effect-" + id, title: effect.name, section: "Individual effects", where: "Effects → " + group,
    intro: effectNotes[id], steps,
    check: "If another layer hides the change, use the arrows to move this one or hide later layers while you work.",
    terms: [["Layer controls", ["Opacity", ...names].join(" · ")], ["Starting values", controls.map((c, i) =>
      names[i] + " " + (c.key === "angle" ? id === "pixel-sort" ? "left to right" : c.initial + "°" : c.key === "size" ? c.initial : Math.round(c.initial * 100) + "%")).join(" · ")]],
  };
}

export const reference: Lesson[] = [
  ...EFFECTS.map(effectLesson),
  ...FILM_EMULATIONS.filter(f => f.id !== "none").map((film): Lesson => ({
    id: "film-" + film.id, section: "Film stocks", title: film.name, where: "Looks → Film stocks → " + film.category,
    intro: film.description,
    steps: [
      "Try " + film.name + " with a suitable photo. Suggested use — " + film.bestFor + ". Open Looks → Film stocks and search by name.",
      "Hover to preview, then click to apply. " + (film.type === "bw" ? "Look for subjects that merge when color disappears. Change Contrast for separation." :
        film.tone === "warm" ? "Check warm highlights against a neutral white. If the skin looks too orange, back off Temperature." :
        film.tone === "cool" ? "Watch the shadows for blue. Compare the skin against a neutral surface before adding more warmth." :
        "Check a neutral surface and your strongest color against the original."),
      "In Edit → Look, compare Film Amount at full strength and halfway. Use Y to inspect the change across a detailed area.",
    ], check: "Try None to remove the film while keeping your other edits. Grain and glow have separate controls under Edit → Effects.",
  })),
  ...PRESETS.map((recipe): Lesson => ({
    id: "recipe-" + recipe.id, section: "Recipes", title: recipe.name, where: "Looks → Recipes",
    intro: recipeAdvice[recipe.id] ?? recipe.description,
    steps: [
      "Save a version of the photo first. Open Looks → Recipes and search for " + recipe.name + ".",
      "Hover over the recipe, then click to apply. Check your brightest and darkest areas with J. Refine Exposure in Edit → Basic for this particular frame.",
      (recipeAdvice[recipe.id] ?? recipe.description) + " Use File → Save look to keep a personal variation.",
    ], check: "Use Undo to restore your previous settings. A recipe can affect more than a single film stock.",
    terms: [["Search tags", recipe.tags.join(" · ")]],
  })),
  ...STUDIO_LOOKS.map((look): Lesson => {
    const layers = look.layers.map(([id]) => EFFECT_BY_ID.get(id)!.name);
    return {
      id: "look-" + look.id, section: "Studio looks", title: look.name, where: "Effects → Studio looks → " + look.group,
      intro: "This stack runs in order from the first layer to the last. " + layers.join(" → ") + ".",
      steps: [
        "In Effects → Studio looks search for " + look.name + ". Save a version and turn off Add to current stack to see this look on its own.",
        "Click to apply. In Applied effects, hide " + layers[layers.length - 1] + " and look at what remains. Turn it back on and adjust its Opacity.",
        "Expand " + layers[0] + ". " + effectNotes[look.layers[0][0]],
      ], check: "Search the guide for a layer name to learn its individual controls. To reuse your variation, include Creative Effect Stack when saving a look.",
    };
  }),
];

export const sections = ["Lessons", ...new Set(reference.map(item => item.section))];
export const entries = [...lessons, ...reference];
export const byId = new Map(entries.map(item => [item.id, item]));
export const normalize = (value: string) => value.toLowerCase().replaceAll("colour", "color").replace(/[-–_/]/g, " ");
const vocabulary: Record<string, string> = {
  exposure: "underexposed overexposed too dark too bright lighten brighter blown out",
  balance: "color cast too warm orange yellow green pink white balance",
  presence: "blurry sharp fuzzy dull washed out foggy",
  brush: "dodge burn select part brighten face local paint",
  gradients: "sky too bright darken background",
  crop: "tilted crooked resize straighten horizon",
  projects: "lost missing restore crash backup reopen",
  export: "download small file resize size print save jpg jpeg png webp",
  ranges: "isolate select change one color",
  video: "movie moving animate animation loop mp4",
  watermark: "logo name credit copyright",
  "time-brush": "paint back earlier edit full screen distraction free history darkroom",
  "blind-date": "compare film stocks tournament mystery",
  "recipe-press": "make box packaging collectible cover artwork",
  "pocket-zine": "photo book booklet print layout eight pages",
  "publish-edition": "publish public share recipe privacy unpublish removal key anonymous take down delete",
  "recipe-shelf": "community gallery remix download artist credit",
  texture: "vintage retro analog analogue",
};
const index = entries.map(item => ({
  item,
  title: normalize(item.title),
  text: normalize([item.title, item.section, item.where, vocabulary[item.id], item.intro, ...item.steps, item.check, ...(item.terms?.flat() ?? [])].join(" ")),
}));

export function findEntries(query: string, group: string) {
  const needle = normalize(query.trim());
  const words = needle.replace(/[?.!,]/g, " ").split(/\s+/)
    .filter(word => !["i", "my", "how", "do", "does", "why", "a", "an", "the", "can", "is", "to", "of", "in", "it", "make", "photo", "picture", "image"].includes(word));
  if (!words.length) words.push(needle);
  const results = index.filter(({ item, text }) =>
    (!group || (group === "Lessons" ? lessons.includes(item) : item.section === group)) &&
    words.every(word => text.includes(word)));
  if (needle) {
    const rank = (title: string) => title === needle ? 0 : title.startsWith(needle) ? 1 : title.includes(needle) ? 2 : 3;
    results.sort((a, b) => rank(a.title) - rank(b.title));
  }
  return results.map(result => result.item);
}
