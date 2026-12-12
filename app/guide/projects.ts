import type { Lesson } from "./lessons";

export const projects: Lesson[] = [
  {
    id: "backlight", title: "Save a backlit portrait", section: "Projects",
    where: "Edit → Basic → Masks → Brush → Compare",
    intro: "A bright window behind someone can leave their face in shadow. Keep the view outside and let a little more light reach the face. On the sample, use the dark wheel for the face and the wall for the window.",
    steps: [
      "Choose a bright patch with a faint pattern and a dark area with a hard edge. Press J to check for lost detail. A pure white spot may have no pattern left to recover.",
      "Raise Exposure until you can see the subject. Watch the bright patch at the same time. If it turns blank, move back to a point where the pattern is visible. Try a small reduction in Highlights.",
      "Open Masks → Brush. Use a soft edge and paint inside the shadow. Press O to check the colored overlay. Hold Option or Alt and brush away any color that spills onto the bright background.",
      "Hide the overlay. Under the mask’s Adjustments, raise Exposure by about a third of a stop. Watch the eyes or wheel rim. If the dark parts still merge, raise Shadows a little. Preserve the deepest shadow under the chin or tire.",
      "Toggle the mask eye. At 100%, look for a bright line just outside the subject and erase any spill. At Fit, reduce Amount until the light still seems to come from behind. Press E to return to the whole picture.",
    ],
    check: "Cover the window with your hand. If the face looks fine on its own but disappears when you uncover the window, darken the bright area slightly with a separate gradient.",
  },
  {
    id: "street", title: "Keep a sunset warm", section: "Projects",
    where: "Edit → White balance → Masks → Linear gradient → Color Mixer",
    intro: "At sunset, the sky can look right while the street below looks blue. Use the sky for mood and the street for detail. On the sample, treat the upper wall as the sky.",
    steps: [
      "In Edit → Basic, look for something normally grey in the street. Warm Temperature until the shadows lose their strongest blue. Leave some warmth on the walls. Watch the sky for orange areas merging together.",
      "Choose Masks → Linear gradient. Put the full-strength line in the sky and the other line just below the horizon. Inspect with O. If the street is covered instead, choose Invert.",
      "Hide the overlay and reduce Highlights on the mask. Look for cloud texture or detail in the wall. If the roofs form a dark stripe, move the transition higher or spread the lines farther apart.",
      "Press E. In Color Mixer, lower orange Saturation a little if the sky still looks painted. Check faces and brickwork because this change reaches every orange area. Undo if they start to look grey.",
      "Press Y and drag across the horizon. Check the transition at Fit. Save a version before trying a cooler alternative.",
    ],
    check: "A street at dusk can stay darker than the sky. Keep enough separation to tell one building from the next and let a few shadows stay deep.",
  },
  {
    id: "night", title: "Make a night sign glow", section: "Projects",
    where: "Edit → Basic → Effects → Glow → Text",
    intro: "Keep the writing on a lit sign sharp while giving the light around it a soft edge. On the sample, watch the window frame against the pale wall.",
    steps: [
      "Look closely at the brightest stroke of a letter or the edge of the window. Lower Exposure a little if it has merged with its neighbor. Use J to check where the light is too strong for the image to show detail.",
      "Raise Bloom under Edit → Effects. Open More. Lower Bloom threshold slowly until the brightest strokes begin to spread light. The threshold decides which bright areas can glow. Raise it again if the entire wall turns hazy.",
      "Increase the spread a small amount. If two letters start to join, narrow it again. Add a touch of Halation and look for a warm rim along the bright edge. Compare with Halation back at zero.",
      "Open Text and add a short caption in a darker area. Keep it away from the haze. At Fit, read the sign first and the caption second. Reduce the caption size if it takes over.",
      "Export a small copy and read the smallest letters at the intended viewing size. If the sign has become a soft block of light, reduce Bloom before adding any sharpness.",
    ],
    check: "With the glow turned down you should be able to find the original bright edge. Keep at least one clear edge in the finished version so the eye has a place to rest.",
  },
  {
    id: "print", title: "Design a two-ink poster", section: "Projects",
    where: "Crop → Effects → Dither → Text → Export",
    intro: "Turn a photograph into a print drawn with two colors. Start with an outline you can recognize from across a room. The car against the wall works well.",
    steps: [
      "Crop vertically and leave quiet space above the subject. Press Enter to apply. Look at the smallest feature that still needs to be recognizable, such as the center of the wheel.",
      "In Effects → Individual effects, add Dither. Choose a Bayer pattern and 1-bit monochrome. Each patch can use black or white. A mixture of dots makes it look grey from a distance.",
      "Compare small and large marks. Stop just before the wheel becomes a single dark disc. Try Floyd–Steinberg for a less regular pattern. Return to Bayer if you want to rotate the pattern with Angle.",
      "Choose Custom and use two colors, one very dark and one pale. Keep the layer opaque. Switch back to black and white if the subject vanishes. It helps you judge whether your two inks are too similar in brightness.",
      "In Text, place a short title above the subject. Check the letters at Fit. Export a PNG at 1× and inspect the dots at 100%. If you need a smaller file, test the pattern at that final scale too.",
    ],
    check: "Step back until the dots blend together. The subject should still read as a shape. This produces a digital image with a print effect. A print shop may need separate files for physical inks.",
  },
  {
    id: "series", title: "Match a set of holiday photos", section: "Projects",
    where: "Looks → Save look → Reference Viewer → Batch export",
    intro: "Use two pictures taken in similar light, one brighter than the other. Aim for the same feeling in both while allowing a sunlit wall to look brighter than a shaded one.",
    steps: [
      "Edit the first picture. Use a shared object, such as a jacket, to judge color. Choose a film under Looks and reduce its Amount in Edit if the fabric loses detail. Save the first project and export a small reference copy.",
      "Use File → Save look. Include only the changes you can repeat, such as the film and color treatment. Give it a name that describes the light. Leave out one-off decorations.",
      "Open the second picture and load the saved look. Open Reference Viewer through Search commands and choose your first exported copy. Compare the same jacket or wall in both. Adjust Exposure on the second picture to suit its light.",
      "If both pictures can use the same settings, remove any crop, mask or caption tied to one composition. Set the output format and scale in Export. In File → Batch export, try the two files together first.",
      "Open both results. If one needs an individual adjustment, use the saved look as a starting point and export that picture separately. Group the remaining pictures by similar light before repeating the batch.",
    ],
    check: "The batch uses a common edit. An adjustment you made for a particular frame needs its own export. Keep the projects alongside the finished files so you can revisit them later.",
  },
];
