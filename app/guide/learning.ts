import { byId } from "./reference";
import type { Lesson } from "./lessons";
import { STUDIO_LOOKS } from "../editor/effects/studioLooks";

export const paths = [
  { id: "start", name: "First photograph", ids: ["first-edit", "compare", "history", "projects", "export"] },
  { id: "people", name: "Light a face", ids: ["exposure", "histogram", "balance", "brush", "backlight"] },
  { id: "travel", name: "Photograph a city", ids: ["composition", "crop", "geometry", "gradients", "mixer", "street"] },
  { id: "analog", name: "Make a film postcard", ids: ["films", "texture", "curves", "titles", "postcard"] },
  { id: "cinema", name: "Design a movie poster", ids: ["titles", "film-posters", "type", "sticker-sheet", "subtitles", "video"] },
  { id: "poster", name: "Print with two inks", ids: ["effects", "studio-looks", "dither", "type", "print"] },
  { id: "lights", name: "Neon after dark", ids: ["glow", "wheels", "night", "effect-ripple", "video"] },
  { id: "collection", name: "Finish a photo set", ids: ["recipes", "proof", "reference", "series", "batch"] },
  { id: "after-hours", name: "After Hours · Make an edition", ids: ["time-brush", "blind-date", "recipe-press", "pocket-zine", "publish-edition", "recipe-shelf"] },
  { id: "grading", name: "Build a color grade", ids: ["curves", "wheels", "scopes", "graph", "match", "author"] },
];

export function pageKey(key: string) {
  const [prefix, suffix] = key.split("/");
  const path = suffix && paths.find(p => p.id === prefix && p.ids.includes(suffix));
  const id = path ? suffix : prefix;
  return { path: path || undefined, id: byId.has(id) ? id : "first-edit" };
}

export function relatedPages(item: Lesson) {
  const { id, section } = item;
  const links = new Set<string>();
  if (section === "Studio looks") {
    const look = STUDIO_LOOKS.find(it => "look-" + it.id === id);
    look?.layers.forEach(([effect]) => links.add("effect-" + effect));
    links.add("studio-looks");
  } else if (section === "Individual effects") {
    links.add("effects");
    const look = STUDIO_LOOKS.find(it => it.layers.some(([effect]) => "effect-" + effect === id));
    if (look) links.add("look-" + look.id);
  } else if (section === "Film stocks") {
    links.add("films");
    links.add("texture");
  } else if (section === "Recipes") {
    links.add("recipes");
    links.add("series");
  } else {
    for (const path of paths) {
      const index = path.ids.indexOf(id);
      if (index < 0) continue;
      if (index) links.add(path.ids[index - 1]);
      if (index < path.ids.length - 1) links.add(path.ids[index + 1]);
    }
  }
  return [...links].map(key => byId.get(key)!);
}

// Prompt for a prediction first. Answers are kept with the lesson in the offline book too.
export const questions: Record<string, [string, string]> = {
  subject: ["A dark road joins the shadow under a car. How can you keep a new effect off the road?", "Mark the road with Background and keep your Foreground strokes inside the car. Inspect the overlay and erase any remaining spill before assigning the mask."],
  "photo-tools": ["A tree appears twice in an exposure merge. What should you check first?", "Check Auto-align frames and look for branches moving between shots. Try Reduce ghosts with the sharpest exposure open as your reference."],
  "first-edit": ["The wall looks right but the wheel is still too dark. What would you try next?", "Raise Shadows a little. Exposure brightens the wall as well, while Shadows concentrates on the dark parts of the wheel."],
  open: ["Why might a RAW file look flatter than the JPEG beside it?", "The camera has already chosen contrast and color for the JPEG. A RAW file still needs an interpretation of the recorded light."],
  workspace: ["A control is grey and won’t move. What should you check before resetting anything?", "Look for the setting that turns on the effect. Bloom spread, for example, needs some Bloom before there is any glow to spread."],
  tour: ["You want to repeat the introduction without disturbing a project. Where do you start?", "On Mac, choose Replay First Light from the start screen or search for it in the editor. The film uses a separate sample."],
  performance: ["A texture looks soft when the photo fits the window. How can you tell if it will survive export?", "Compare at 100% and inspect a small test export at actual size. Fitting the whole picture into a small space blends fine detail together."],
  projects: ["Which file lets you move a caption tomorrow?", "Open the .silvergrain project. An exported image contains the finished pixels, so its caption can no longer be moved as a separate layer."],
  offline: ["You’re about to travel without internet. What should you test while still at home?", "Open the tools and save a project locally. Disconnect briefly and check the editor, project and intended export on that device. Keep the downloaded handbook as a separate copy."],
  mac: ["A project disappeared from Open Recent after you renamed it. Where is the edit?", "Open the renamed .silvergrain file from Finder. The recent list remembers where the file was, while the project carries the edits."],
  compare: ["When is Fit more useful than 100%?", "Fit shows the balance of the whole picture. Use 100% to check small details like a grain pattern or the edge of a mask."],
  histogram: ["A night scene has a large peak near the left edge. Must you brighten it?", "It may simply have many dark pixels. Check the important shadows with J and look for detail where you need it. A dark sky can stay dark."],
  history: ["How can you explore a second look and still find the first one later?", "Save a named version before starting the second edit. Save the project as well so the comparison survives closing the photo."],
  reference: ["Why put a second photo beside your edit instead of using the split view?", "The reference shows another picture you are trying to match. The split lets you compare changes in the same frame."],
  exposure: ["A bright sky is already at its limit. What happens if you add a full stop?", "Exposure doubles the light level across the picture. Bright cloud detail can disappear, so lift Shadows first or brighten only the subject."],
  balance: ["White paper looks green. Why might making it warmer fail?", "Temperature moves between blue and yellow. For green light move Tint toward magenta, then check Temperature again."],
  presence: ["Why can sharpening make a noisy wall look worse?", "Sharpening increases small edge differences. It can emphasize speckles along with real detail. Check a smooth area as well as a sharp edge."],
  curves: ["The middle point goes up while both ends stay put. What should happen?", "Middle tones become brighter, with the deepest black and pure white still anchored. Look for the change on a shaded wall."],
  mixer: ["You darken a blue sky and a jacket changes too. Why?", "The mixer selects a family of colors across the frame. To work only on the sky, use a mask with a boundary at the horizon."],
  wheels: ["Why did a blue tint appear in dark hair along with the background?", "A Shadows wheel targets dark tones wherever they occur. Lower its color strength or use a mask if only the background needs cooling."],
  crop: ["Why do the corners disappear when you level a tilted photo?", "Rotation leaves gaps around a rectangle. A tighter crop keeps those gaps outside the finished frame. Leave extra room before you straighten."],
  composition: ["Will a line from the composition guide appear in your export?", "The lines are for judging placement. Add a visible border or frame separately if you want one in the saved picture."],
  geometry: ["The horizon is level but the sides of a tower lean together. What is different here?", "Pointing the camera upward can make parallel edges appear to meet. Try a vertical perspective adjustment, then check the crop."],
  glow: ["The whole wall is glowing. Which setting decides what gets to glow?", "Raise the threshold in More. Fewer surfaces are bright enough to qualify. Spread changes how far the existing glow reaches."],
  texture: ["Why look at a vignette at Fit and grain at 100%?", "A vignette changes how the corners relate to the center. Grain is tiny, so a reduced view can hide its pattern."],
  beam: ["The shaft of light looks pasted on. What can the original shadows tell you?", "Trace their direction back toward the light. Place the beam’s source there and lower its strength until it agrees with the existing light."],
  brush: ["The overlay is red, yet hiding it reveals no change. What is missing?", "Painting specifies an area. Raise Exposure under the mask’s Adjustments and check that its eye and Amount allow it to show."],
  gradients: ["Why does a dark stripe appear along the horizon?", "The adjustment fades too quickly. Spread the two outer lines apart to soften the transition, then check the strength."],
  ranges: ["Why did the blue cup across the room light up in the overlay?", "Color range finds similar colors anywhere. Narrow the range or subtract the cup with a brush."],
  combine: ["You need just the bright parts inside an oval. How do you keep both restrictions?", "Start with a radial selection and intersect it with a luminance range for the bright areas. Only the overlap remains."],
  films: ["How would you weaken the film color while keeping your own brightness adjustment?", "Reduce the film’s Amount under Edit → Look. Choose None to remove the stock entirely and keep the other edits."],
  "time-brush": ["You only want the old sky. What happens if you choose Restore?", "The whole editor returns to that history step. To keep today’s foreground, select the earlier frame in Time Machine and brush over the sky."],
  "blind-date": ["You want another four prints before you change the photo. What do you choose?", "Deal four more. ‘Apply film and close’ and ‘Put it on the box’ both apply the winner to your photo."],
  "recipe-press": ["Which file would let a friend try the look on a different photo?", "Save recipe creates a .slvr. The artwork PNG shows the cover with your photograph. Review any text and included assets before sending a local file."],
  "pocket-zine": ["Why leave the ends of the middle crease uncut?", "Those ends hold the pages together. The short slit opens into a diamond as you push the ends toward each other."],
  "publish-edition": ["Which part of the publication receipt should you share?", "Share only the public link. Store the private removal key separately. Someone with the key could take the edition down."],
  "recipe-shelf": ["How do you keep the connection to the artist whose look you started from?", "Choose Remix in Recipe Press on their edition. Check the credit on the publishing screen before you share your own version."],
  recipes: ["Why can a recipe that worked indoors look too warm outside?", "The recipe carries several choices into different light. Check Temperature against a neutral surface and adjust it for the new frame."],
  effects: ["How could you tell which layer is hiding an earlier effect?", "Switch the uppermost suspect off with its eye, then check the others one at a time. Lower the responsible layer’s Opacity to let earlier detail show through."],
  "studio-looks": ["How do you find the source of a heavy texture in a Studio look?", "Select one layer at a time and reduce its Opacity to zero. Restore it before trying the next so only one thing changes."],
  dither: ["Where did Angle and Phase go after choosing Floyd–Steinberg?", "Diffusion distributes the difference to nearby pixels. It has no repeating screen to rotate or shift. Choose a Bayer method for those controls."],
  match: ["Why might a forest give a poor color match for a face?", "The forest is mostly green, so its overall colors reflect the subject as well as the light. Pick a reference with similar contents."],
  author: ["Will a .cube file carry a title or a crop to another photo?", "A table describes how input colors change into output colors. It cannot place words or cut out the edges of an image. Keep the editable project too."],
  graph: ["Why did moving a box in the diagram leave the photo unchanged?", "Dragging changes the diagram’s layout. Use the order controls to change when the edit runs."],
  scopes: ["You want to locate the bright side of the frame. Which display keeps that information?", "The waveform keeps left and right positions from the photograph. The histogram counts how often each brightness occurs across the whole frame."],
  titles: ["How can you tell whether someone on a phone will be able to read the caption?", "Shrink the view or open a small export on the phone. At 100% on a large display, even tiny lettering can look generous."],
  type: ["The lines are touching but the letters are evenly spaced. What should you change?", "Increase Leading for space between lines. Tracking changes space between letters."],
  "sticker-sheet": ["How would you reuse your sticker in a new photograph and still change its words?", "Choose Save to sheet. The next sticker you add from the sheet is a separate editable layer. Sticker PNG gives you a finished image on transparency."],
  "film-posters": ["You like the position and color of your title. How can you try a new layout around it?", "Lock the title layer, then choose a poster in Director’s mode. Check the new tagline and cast against the title before exporting."],
  subtitles: ["A line of dialogue should disappear for a second before the next one. How do you make the pause?", "Set the first cue’s Out one second before the next In. Preview the track and check that the picture is clear during the gap."],
  watermark: ["The photographer’s name appears in the file information but is invisible on the picture. Why?", "A credit in the file information is separate from visible lettering. Use the watermark controls to place a name on the image and check the output."],
  "studio-motion": ["Why does the pavement move with the reflection?", "The motion mask reaches beyond the water. Erase the spill and allow space for the ripple near the edge, then watch a whole cycle."],
  "studio-exposure": ["How can you hide the second image outside the subject?", "Use a mask for the subject and choose it as the blend area. Inspect its coverage and check that the intended mask is still available."],
  "studio-stock": ["Why try the same custom stock on a second photograph?", "A stock that works for dark hair may be too strong on bright fabric. Include both kinds of detail in your checks before saving a final version."],
  proof: ["What stays the same in the five previews?", "The photograph and other settings stay fixed while the chosen control varies. Look at the same detail in each preview."],
  export: ["What size does a 4000 × 3000 crop become at half scale?", "2000 × 1500. Both sides are halved, so the picture contains one quarter of the pixels."],
  presets: ["Will a square export preset center a face inside a square?", "Set the square crop yourself first. Check the face and any text near the edges before choosing the export settings."],
  carousel: ["Why inspect the before slide before posting?", "It keeps the framing, but omits finishing overlays including the watermark. Decide whether you want to share that version."],
  batch: ["Why can a successful batch still give you unusable pictures?", "The same crop or caption can land in the wrong place on another frame. Inspect two different compositions before committing the full set."],
  video: ["A loop feels too fast. Do you need more frames each second?", "Increase the duration to spread the movement over more time. Frame rate mainly changes how smoothly you see that movement."],
  backlight: ["How do you spot an overdone local correction?", "Toggle the mask. A pale edge around a subject points to spill. A face brighter than its light source usually needs a lower Amount."],
  street: ["Why might a second adjustment to the sky be safer than cooling the whole frame?", "The street and sky can have different light. A gradient lets you protect the street while changing the sky."],
  night: ["The glow starts in the right place but fills the gaps between letters. What should you lower?", "Reduce Bloom spread under More. The threshold controls which parts emit the glow and spread controls how far it reaches."],
  print: ["How can two inks make the wall look grey?", "At a distance your eye combines nearby light and dark dots. Their proportions make one patch look darker than the next."],
  series: ["Which pictures should you take out of the batch?", "Separate any frame that needs a unique exposure, mask, title or crop. Export it individually with the shared look as a starting point."],
  postcard: ["Why recheck the wheel after applying black and white?", "Two different colors can become the same grey. Restore separation with a small local change to brightness."],
  troubleshoot: ["How can an edit disappear even when its layer is enabled?", "Before view, a held preview or an empty mask can hide the result. Return to the normal view and check coverage and strength."],
  shortcuts: ["You press T and see a letter instead of a tool. What happened?", "A text field has focus. Finish typing, click outside the field and try T again."],
};
