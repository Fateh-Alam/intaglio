import type { StudioTool } from "./StudioPanel";

export const LESSONS: Record<StudioTool, {
  title: string;
  action: string;
  experiment: string;
  slider: string;
  project: string;
  sections: { title: string; steps: string[] }[];
}> = {
  motion: {
    title: "Motion Prints",
    action: "Disturb the surface",
    experiment: "Brush across the surface to send a ripple through the film.",
    slider: "Film thickness",
    project: "Make reflections move while the surrounding scene stays still.",
    sections: [
      { title: "Choose a frame", steps: [
        "Open a photograph with recognizable still structures and a continuous surface that could move. Rain reflections, water in a glass, smoke, and mirrored glass are good places to start.",
        "Finish the crop before painting. Leave room between the moving area and high-contrast edges that must stay anchored, such as a person's shoes at the edge of a puddle.",
        "In the top toolbar, select Studio, then Motion. Choose Paint motion. Silvergrain creates a Ripple layer and its own brush mask in one edit.",
      ] },
      { title: "Paint the motion", steps: [
        "In Masks, paint through the interior of the reflection. The colored overlay shows coverage. A blank mask leaves the picture still.",
        "Set Brush Size for the broad part of the puddle. Reduce it near edges, then use Feather to soften the boundary. Hold Option while brushing to erase, or choose Erase in the brush controls.",
        "Zoom in as you approach a hard boundary. Leave a small margin so refraction does not appear to pull detail out of the pavement or a face.",
        "If you switch away, choose Edit motion mask to return to the same strokes. Hiding the overlay leaves the mask active.",
      ] },
      { title: "Judge a complete loop", steps: [
        "Start with moderate Strength and a small Ripple size. Strength changes displacement. Size changes the spacing of the wave and its reach.",
        "Drag Phase to inspect individual positions. Then choose Preview loop and let it wrap several times. Watch the edge of the mask as the cycle repeats.",
        "If the border seems to breathe, soften or erase the outer edge. If the image looks bent rather than fluid, reduce Strength before adjusting the mask again.",
        "Stop preview before making a precise edit. The underlying frame returns to the chosen Phase. The project saves that phase and the brush strokes.",
      ] },
      { title: "Export and check", steps: [
        "Choose Export MP4. Try 5 s, 720p, and 24 fps for a quick proof. A shorter duration moves through the same full cycle faster.",
        "Include titles and watermark if they belong in the delivery. Keep the crop and aspect as previewed. On Mac, select a destination folder and Silvergrain names the movie for you.",
        "Open the saved MP4 and replay across the seam. Confirm the reflections move and the rest of the frame reads as still. Video compression can change small pixel values throughout the frame.",
        "Save a .silvergrain project to keep the editable mask and effect. The MP4 is a finished movie. If Export MP4 is disabled, check that Ripple is enabled and the local H.264 encoder is available.",
      ] },
    ],
  },
  exposure: {
    title: "Double Exposure",
    action: "Overlap two films",
    experiment: "Drag one exposure through the other and watch the light build where they overlap.",
    slider: "Layer overlap",
    project: "Align and blend two photographs in a single frame.",
    sections: [
      { title: "Choose complementary images", steps: [
        "Open your base photograph first. A clean portrait silhouette, a building against an even sky, or a simple landscape gives the second exposure a readable shape.",
        "Choose Effects → Double Exposure → Add second photo. On Mac you can also choose Studio → Exposure. The second file can be JPEG, PNG, or WebP. The base photo can be RAW.",
        "Silvergrain prepares an sRGB second image with a longest edge up to 4,096 pixels and embeds that prepared image inside the saved project.",
      ] },
      { title: "Align the two exposures", steps: [
        "Set Opacity around 50 percent while aligning the images. Both layers should remain visible as you work.",
        "Use Scale to size the second image. Use Move horizontally and Move vertically to put its main subject in the right place. Rotation corrects tilt or creates a deliberate diagonal.",
        "Choose Normal for a straight blend, Screen for a luminous blend where light detail carries through, or Multiply for darker overlap. Return to Opacity after selecting a mode.",
        "Lighten or Darken picks the brighter or darker channel. Add builds up lights quickly. Overlay increases contrast. Difference turns matching pixels black, useful when aligning similar shots. Exclusion makes a softer negative effect.",
        "If part of the second image runs beyond its own edges, the base photograph fills that area. Scale up or move it back if the edge lands somewhere unintended.",
      ] },
      { title: "Decide what shows through", steps: [
        "For manual control, choose Paint exposure mask. Brush over the areas where the second photograph belongs. A base portrait can keep the eyes clear while a forest appears in the coat and background.",
        "Use Edit exposure mask to refine it later, and soften hard edges with Feather. The Blend area chooser also accepts a mask you already made elsewhere in the project.",
        "For a tone-based blend, choose Luminance. Brightness threshold decides which brighter areas of the base show the second photo. Increase it to confine the layer to brighter tones.",
        "Increase Luminance feather if the transition looks like a cutout. Choose Whole photo to see the unmasked blend again.",
      ] },
      { title: "Save a composite you can revisit", steps: [
        "Save a .silvergrain project, then reopen it and check the blend, transform, and mask. The archived exposure travels with the project.",
        "Use Export for a finished PNG or JPEG. Inspect a face, a boundary, and a bright region at 100 percent before exporting. An exposure composite needs a full-frame render, so reduce export size if it exceeds the GPU limit.",
        "To start over, Remove second photo clears the compositing layer. Use Undo to restore it. Replace second photo starts a fresh alignment for the new source.",
      ] },
    ],
  },
  stock: {
    title: "Film Stock",
    action: "Tune the emulsion",
    experiment: "Move the light across the frame. Grain responds differently in shadows and highlights.",
    slider: "Emulsion response",
    project: "Build a reusable recipe for grain, halation, and tone-dependent color.",
    sections: [
      { title: "Pick a useful test frame", steps: [
        "Open a photo that contains deep shadow, midtone texture, and a visible highlight with a dark border. A lamp after dusk or backlit portrait makes all three easier to judge.",
        "Set basic exposure and white balance first. A custom response will be easier to compare once neutral tones look right.",
        "Choose Studio → Film → Create a stock and give it a name. Silvergrain starts with a moderate grain and halation amount so you can see the controls change the picture.",
      ] },
      { title: "Shape the grain response", steps: [
        "Use 100 percent zoom. Grain is anchored to the source image and can become hard to see in the fitted preview.",
        "Set Grain amount first. Shadow grain and Highlight grain control how much of that amount survives at the ends of the tonal range. Midtones retain the full chosen amount.",
        "For a clean portrait, keep Highlight grain low. Raise Shadow grain for texture in dark fabric or walls. If pores or flat areas feel harsh, lower Grain amount before sacrificing detail.",
      ] },
      { title: "Treat light and color separately", steps: [
        "Raise Halation strength until bright edges glow into adjacent darker pixels. Halation threshold controls which highlights qualify. A higher threshold leaves ordinary bright tones clearer.",
        "Adjust Halation spread to shape the width. Start narrow. Change Halation color for a different glow tint. Color on its own cannot create a halo where no light crosses the threshold.",
        "Exposure color shift changes the difference between the color response in highlights and shadows. Positive values warm lighter tones and cool darker ones. Negative values reverse the shift.",
        "Film gamma changes the tonal response. After adjusting it, check your threshold again because different tones may now produce a visible halo.",
      ] },
      { title: "Reuse the stock", steps: [
        "Choose Save stock. A saved stock is local to this app profile. Saving under the same name updates that entry.",
        "Open a different photo, open Film, and choose the stock from Saved stocks. Its settings become one undoable edit.",
        "Test the stock on a second scene before calling it finished. Save a new name for a milder variant, and use .silvergrain project files when you need to preserve a specific edit.",
      ] },
    ],
  },
};
