export const CHAPTERS = [
  { id: "library", label: "Library" },
  { id: "edit", label: "Edit" },
  { id: "masks", label: "Masks" },
  { id: "grade", label: "Grade" },
  { id: "create", label: "Create" },
  { id: "deliver", label: "Deliver" },
] as const;

export type Chapter = (typeof CHAPTERS)[number]["id"];
export type SpectralMode = Exclude<Chapter, "create"> | "motion" | "exposure" | "stock" | "arrival";

export const WALKTHROUGH: Record<Chapter, {
  title: string;
  prompt: string;
  adjustment: string;
  gesture: string;
  open: string;
  topics: string[];
}> = {
  library: {
    title: "From folder to photograph",
    prompt: "Sweep across the contact sheet to inspect a frame. Etch keeps the entire shoot within reach while you cull.",
    adjustment: "Scan position",
    gesture: "Sweep the sheet",
    open: "Open Library",
    topics: [
      "Reference a folder of RAW or finished photos on this Mac. Keep the files where they are.",
      "Cull with the arrows, P and X, then rate with 0–5. Space opens the large preview and E opens the original.",
      "Use folder and rating filters to find the next set. Batch export writes selected photos to a destination folder.",
    ],
  },
  edit: {
    title: "Read the whole photograph",
    prompt: "Move the comparison line across the scene. Look for changes in dark detail, highlights, and color.",
    adjustment: "Comparison position",
    gesture: "Move the comparison",
    open: "Try the Edit panel",
    topics: [
      "Open JPEG, PNG, WebP, or a supported camera RAW. Set white balance and exposure before shaping contrast.",
      "Use Before, Split, snapshots, and History to see what changed. Inspect at Fit and at 100 percent.",
      "Choose a crop, straighten the horizon, correct optics and geometry, then tune detail, grain and glow.",
    ],
  },
  masks: {
    title: "Give an edit a boundary",
    prompt: "Drag the selection across the scene. The local adjustment follows its coverage.",
    adjustment: "Edge softness",
    gesture: "Place a soft mask",
    open: "Try masking a photo",
    topics: [
      "Start with a brush, radial, linear, luminance, or color-range mask.",
      "Add, subtract, or intersect mask parts. Use the coverage overlay to check what the adjustment will reach.",
      "Adjust the selected area independently. Zoom in to refine edges, and hold Option to erase a brush stroke.",
    ],
  },
  grade: {
    title: "Shape how color relates",
    prompt: "Move the color separation control. Watch the cool shadows and warm highlights change independently.",
    adjustment: "Color separation",
    gesture: "Swap the response",
    open: "Open Grade",
    topics: [
      "Start with Film Looks, tone curves, the color mixer, or wheels. Open scopes to inspect luminance and color.",
      "In Grade, reorder supported nodes and adjust their contribution. Save versions to compare two directions.",
      "Import a .cube LUT, match a reference, author a color grade in LUT Studio, or save a reusable .etchlook recipe.",
    ],
  },
  create: {
    title: "Give the frame a new behavior",
    prompt: "Use the spectral surface to explore local motion, a second exposure, or the response of a film stock.",
    adjustment: "Spectral response",
    gesture: "Disturb the surface",
    open: "Open Creative Studio",
    topics: [
      "Browse Effects, preview a look before applying it, then reorder and tune the effect stack.",
      "Paint a Motion Print, transform a Double Exposure, or create and reuse a Film Stock.",
      "Use the Text panel to place titles, captions, and watermarks with guides and on-photo controls.",
    ],
  },
  deliver: {
    title: "Make the final frame",
    prompt: "Close the aperture around the composition. Use the frame edges to check what survives the crop.",
    adjustment: "Frame aperture",
    gesture: "Reframe the print",
    open: "Open export",
    topics: [
      "Save an editable .etch project with the original and its project assets. Open it later from Finder or File.",
      "Export a still with a chosen format, scale, quality, and metadata policy. Use a proof sheet or batch export for a group.",
      "Export animated Creative Effects as H.264 MP4. Choose the loop length, size, frame rate, and whether to include titles.",
    ],
  },
};
