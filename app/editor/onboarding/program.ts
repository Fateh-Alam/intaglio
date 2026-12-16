/** Each shot names its live demonstration. Effect shots use the catalogue ID. */
export type Reel = {
  title: string;
  id: string;
  shots: { id: string; title: string; text: string; features: string[] }[];
};

export const reels: Reel[] = [
  {
    id: "frame", title: "The frame",
    shots: [
      {
        id: "raw", title: "From the camera",
        text: "Open or drop a photo. In RAW development, adjust the sensor settings and choose Develop RAW to start again with your edits intact.",
        features: ["JPEG, PNG, WebP", "DNG, CR2, CR3, NEF", "ARW, RAF, ORF, RW2", "Apple RAW or LibRaw", "16-bit linear colour", "As-shot white balance", "Temperature and Tint", "Sensor exposure", "Highlights · Clip, Camera default, Recover"],
      },
      {
        id: "workspace", title: "Inspect the negative",
        text: "Zoom to 100% and move the navigator across the frame to check focus.",
        features: ["Fit and 1:1 loupe", "Zoom and pan", "Navigator", "Hide panels", "Black or grey surround", "Draft, Balanced, Quality", "Search commands ⌘K", "Keyboard shortcuts /", "Photo info · dimensions and label", "Title, caption, creator, copyright, keywords"],
      },
      {
        id: "geometry", title: "Crop and straighten",
        text: "Draw along a tilted horizon, then correct the perspective until the verticals stand straight.",
        features: ["Free and original crop", "Aspect ratios", "Draw horizon", "Angle ±45°", "Scale", "Lens distortion", "Vertical and horizontal keystone", "Anamorphic squeeze", "Thirds, centre and golden guides", "Photo tools · Perspective"],
      },
      {
        id: "split", title: "Before and after",
        text: "Watch the same detail cross from warm colour into black and white as the dividing line moves.",
        features: ["Show before", "Before / after split", "Clipping warnings", "Dock or float histogram", "Reference Viewer · pin and zoom", "Square, portrait and story guides", "Carousel guides ×2 and ×3", "Three-slide carousel ZIP"],
      },
    ],
  },
  {
    id: "light", title: "Light and colour",
    shots: [
      {
        id: "develop", title: "Set the exposure",
        text: "Lift the dark side of the car while keeping the brightest reflections under control.",
        features: ["Exposure ±5 EV", "Contrast", "Highlights and shadows", "Whites and blacks", "Protect highlights", "Type an exact value", "Option-drag for fine control", "Photo tools · Exposure merge", "Reduce ghosts", "Save HDR"],
      },
      {
        id: "math", title: "One stop",
        text: "The renderer works in linear light. It multiplies each channel by two raised to the exposure value. Half a stop gives about 1.41 times the light.",
        features: ["Linear RGB", "Exposure in EV", "Floating-point precision", "Tone mapping", "Display conversion"],
      },
      {
        id: "curves", title: "Tone curve",
        text: "Look above the wheel. Lifting the low end of the blue curve cools the dark paint.",
        features: ["RGB master", "Red", "Green", "Blue", "Histogram backdrop", "Add and drag points", "Drag off to remove"],
      },
      {
        id: "mixer", title: "Colour mixer",
        text: "Balance the light with temperature and tint, then change the paintwork in one of eight colour bands.",
        features: ["Temperature and tint", "Vibrance and saturation", "OKLCH mixer", "Hue, saturation, luminance", "Red, orange, yellow", "Green, aqua, blue", "Purple, magenta", "Protect skin tones"],
      },
      {
        id: "grade", title: "Colour wheels",
        text: "Cool the shadows and warm the highlights, then move the balance to decide where they meet.",
        features: ["Luminance per wheel", "Shift-drag for strength", "Balance between shadows and highlights"],
      },
      {
        id: "monochrome", title: "Black and white",
        text: "Pull saturation all the way down and deepen the blacks to bring out the silhouette.",
        features: ["Saturation −100", "Black and white points", "Contrast", "Monochrome film stocks", "Photography styles", "Black & White · Red, Green, Blue", "Noir · Smoke, Carbon, Night"],
      },
    ],
  },
  {
    id: "grading", title: "Pro grading",
    shots: [
      {
        id: "engine", title: "On your GPU",
        text: "Silvergrain sends supported Mac previews through Rust and wgpu to Metal. Its Three.js renderer uses WebGL 2 for this film and as a fallback in the editor.",
        features: ["Metal", "WGSL shaders", "Three.js", "WebGL 2", "GLSL shaders", "Render graph", "16-bit floating-point working buffers"],
      },
      {
        id: "layout", title: "Edit order",
        text: "In Grade, choose Earlier or Later to change the edit order. Choose View nodes and drag to rearrange the diagram without changing the photo.",
        features: ["Grade graph", "Apply", "Step strength", "Node mask", "Input and mix", "Serial, Parallel, Layer", "Basic adjustments", "Tone curve", "Masked adjustments", "Film emulation"],
      },
      {
        id: "vector", title: "Read the scopes",
        text: "Check brightness across the picture on a waveform and see which hues dominate on the vectorscope.",
        features: ["Luma waveform", "RGB parade", "RGB waveform", "Vectorscope", "Skin hue reference", "RGB histogram", "HDR · BT.2020 PQ", "Check every pixel"],
      },
      {
        id: "lut", title: "Color looks",
        text: "Save the colours and contrast of your grade as a .cube file. Apply that look to another photo without carrying over crops, masks or grain.",
        features: ["Match photo", "Import .cube", "Look strength", "Create LUT", "Lift, gamma and gain", "Saturation and temperature", "Export look as .cube", "LUT resolution · 33³ or 65³", "sRGB"],
      },
    ],
  },
  {
    id: "local", title: "Masks and optics",
    shots: [
      {
        id: "masks", title: "Build a mask",
        text: "Place a soft circle of light over the subject or narrow it to a colour picked from the photo.",
        features: ["Linear gradient", "Radial gradient and rotation", "Luminance range", "Colour range", "Pick from photo", "Range and smoothness", "Add, subtract, intersect", "Invert", "Overlay and amount"],
      },
      {
        id: "range", title: "Where masks meet",
        text: "Select the warm wall by hue. Intersect it with a lightness range so only the sunlit plaster changes.",
        features: ["OKLCh colour range", "OKLab lightness", "Chroma", "Feather", "Intersect", "Subtract", "Invert the result"],
      },
      {
        id: "object", title: "Object mask",
        text: "A point on the wall starts a selection. Nearby pixels join if their colour is close enough and the edge between them is weak.",
        features: ["Selection study", "Add and remove points", "Tolerance", "Edge snap", "Hair refinement", "Brush cleanup"],
      },
      {
        id: "depth", title: "Depth mask",
        text: "Choose a band of distances and soften its edges. A camera can supply depth, or you can bring an aligned greyscale map. We drew this one by hand.",
        features: ["Camera depth in supported HEIC or JPEG", "Read depth from photo", "Black to white map", "Lower and upper depth", "Depth falloff", "Invert", "Photo tools · Depth lens blur", "Focus stack", "Auto-align frames"],
      },
      {
        id: "brush", title: "Paint the edit",
        text: "Brush exposure or colour onto the subject and erase the spill along its edges.",
        features: ["Paint and erase", "Pen pressure", "Brush size", "Feather", "Option to erase", "Local light and colour", "Local curves and wheels", "Mask visibility and naming"],
      },
      {
        id: "detail", title: "Recover texture",
        text: "Cut through haze, shape contrast in fine textures and sharpen the edges you want to keep.",
        features: ["Clarity", "Dehaze", "Sharpening", "Inspect at 100%", "Photo tools", "Healing & cloning", "Frequency separation", "Save copy", "HDR Scape · Natural, City, Sky", "Drama · Storm, Stage, Steel"],
      },
      {
        id: "optics", title: "Direct the light",
        text: "Place a beam across the subject and adjust how quickly it falls away into shadow.",
        features: ["Light beam strength", "Horizontal and vertical position", "Warm, neutral, cool", "Falloff", "Shine", "Rim glow", "Anamorphic streaks", "Colour fringing", "Vignette", "Chromatic Aberration · Prism, Offset, Orbit"],
      },
      {
        id: "halo", title: "Halation",
        text: "The renderer isolates bright reds and blurs them across the frame in two directions. It tints that light and blends it back around high-contrast edges.",
        features: ["Red channel threshold", "Nine samples per Gaussian pass", "Spread", "Stock halo colour", "Strength"],
      },
      {
        id: "glow", title: "Halation and bloom",
        text: "Halation colours the rim. Bloom adds a softer wash of light around highlights. Each has its own threshold and spread.",
        features: ["Halation", "Bloom", "Separate brightness thresholds", "Independent spread controls", "Photo styles", "Bloom · Pearl, Amber, Frost", "Glow · Silk, Haze, Velvet"],
      },
    ],
  },
  {
    id: "darkroom", title: "The film lab",
    shots: [
      {
        id: "film", title: "Try a stock",
        text: "Each stock mixes the red, green and blue channels differently. Watch the same light pass through three stocks. Use the stock’s slider to blend it in.",
        features: ["Film stocks", "Recipes", "Search by mood or use", "Hover preview", "Film amount", "Grain & halation", "Film border", "Border opacity", "Photo tools · Film negative", "Film Vault"],
      },
      {
        id: "recipe", title: "Film recipes",
        text: "Blockbuster mixes a stock with contrast, halation, grain and a vignette. Recipe strength brings the settings in together. Each control stays editable.",
        features: ["Presets", "Blockbuster", "Teal and orange", "Recipe strength", "Individual adjustments", "Favourites", "Save a look", "Playground"],
      },
      {
        id: "tone", title: "Film response",
        text: "Soften the transition into black with the toe and roll bright reflections into white with the shoulder.",
        features: ["Toe", "Shoulder", "Density", "Colour crossover", "Tonal desaturation"],
      },
      {
        id: "grain", title: "Grain by tone",
        text: "Let the grain show in the bright paintwork and ease it back in the shadows.",
        features: ["Grain amount", "Shadow grain", "Highlight grain", "Native-scale grain proofs"],
      },
      {
        id: "stock", title: "Build a stock",
        text: "Design how a stock handles colour, texture and highlights, then save it for another photograph.",
        features: ["Studio Film Stock", "Neutral comparison", "Grain by tone", "Halation strength, threshold and spread", "Halo colour", "Exposure colour shift", "Film gamma", "Save and recall stocks", "Studio tutorial"],
      },
    ],
  },
  {
    id: "effects", title: "Special effects",
    shots: [
      {
        id: "grunge", title: "Grunge",
        text: "Broad stains and fine fibres come from layers of noise at different scales. The paper and stain colours set the palette. Distress controls how much shows through.",
        features: ["Procedural texture", "Texture scale", "Distress", "Angle", "Stain and paper", "Phase", "Photography styles", "Oxide, Slate, Canvas", "Fine tune"],
      },
      {
        id: "stack", title: "Stack the effects",
        text: "Layer a halftone over a cyanotype and watch the blue print break into dots.",
        features: ["Effects and Studio looks", "Darkroom · 8 editable stacks", "Layered previews", "Category and search", "Preview on your photo", "Append or replace", "Move up or down", "Layer opacity", "Hide, show, remove or clear", "Retrolux · Flare, Attic, Dusk", "Vintage · Linen, Teal, Rose"],
      },
      {
        id: "fx:ascii-studio", title: "ASCII Studio",
        text: "Write a sequence of characters from sparse to dense and let brightness choose which one prints.",
        features: ["Character ramp", "Character size", "Colour", "Foreground and background", "Invert tone mapping", "Phase", "Braille and block characters"],
      },
      {
        id: "fx:dither", title: "Dither",
        text: "Rebuild smooth gradients with a handful of colours arranged in a fine pattern.",
        features: ["Pixel size", "Dither strength", "Error diffusion", "Bayer screens", "Dots, lines and noise", "Palette presets", "2–16 custom colours", "Angle and phase", "Invert tone mapping"],
      },
      {
        id: "fx:risograph", title: "Risograph",
        text: "Shift two ink colours slightly out of register to leave a bright edge around the subject.",
        features: ["Two ink colours", "Screen size", "Misregistration", "Angle", "Halftone", "Engraving", "Studio Frame and Stamp Ink captions", "Studio Frame · Gallery, Slide, Torn"],
      },
      {
        id: "fx:ripple", title: "Freeze a ripple",
        text: "Play a wave through the image and freeze it where the distortion catches a reflection.",
        features: ["Wavelength", "Displacement", "Phase", "Play effect", "Freeze frame", "Video export", "Motion Blur · Pan, Rush, Swirl"],
      },
    ],
  },
  {
    id: "studio", title: "Studio and titles",
    shots: [
      {
        id: "exposure", title: "Double exposure",
        text: "Try Screen from the nine blend modes to add the aurora to dark paint. Move the second photo or set a threshold to keep it in bright reflections.",
        features: ["Use practice overlay", "Normal, Screen, Multiply", "Lighten, Darken, Overlay", "Difference, Add, Exclusion", "Opacity", "Scale, move and rotate", "Whole photo", "Paint or reuse a mask", "Luminance threshold", "Luminance feather"],
      },
      {
        id: "motion", title: "Motion Prints",
        text: "Paint a ripple into one part of a still and keep the rest of the frame steady.",
        features: ["Paint motion", "Edit motion mask", "Strength", "Ripple size", "Phase", "Loop preview", "Remove motion", "Export MP4"],
      },
      {
        id: "titles", title: "Title cards",
        text: "Place a title, subtitle or credit block directly on the photograph and drag it into alignment.",
        features: ["Opening titles and posters", "Captions and caption boxes", "Datelines and credits", "Type looks and uploaded fonts", "Size, weight, case and italic", "Tracking, leading and wrap", "Alignment and snapping", "Colour, shadow, glow and outline", "Layer opacity"],
      },
      {
        id: "watermark", title: "Sign the frame",
        text: "Anchor your signature in a corner or put a visible proof mark across the centre.",
        features: ["Text watermark", "Four corners or centre", "Size and opacity", "Cinema bars", "Darken behind titles", "Title safe", "Action safe"],
      },
    ],
  },
  {
    id: "versions", title: "The edit desk",
    shots: [
      {
        id: "proofs", title: "Proof sheet",
        text: "Compare five variations of one setting. In Blind Date, pick between pairs of prints and reveal the winning look.",
        features: ["Exposure", "Contrast", "Temperature", "Grain centre detail", "Halation", "Full proof sheet", "Apply variation", "Contact Sheet", "Blind Date"],
      },
      {
        id: "history", title: "Versions and snapshots",
        text: "Keep a snapshot before a bold change. In Time Brush, scrub through your edits and paint part of an earlier version back in.",
        features: ["Undo and redo", "Jump through history", "Clear history", "Virtual copies", "Preview, rename and restore", "Take snapshot", "Compare with current", "Copy and paste settings", "Time Brush", "Darkroom"],
      },
      {
        id: "portable", title: "Save a recipe",
        text: "Save a .slvr to reuse selected settings. In Recipe Press, design a box and publish the look for others to remix. The public cover uses Firebird.",
        features: ["Apply .slvr look", "Selected settings", "Grade graph", "Reusable LUTs and fonts", "Undo on import", "Older .etchlook and .int files", "Recipe Press", "Publish and remix"],
      },
      {
        id: "archive", title: "Save as Project",
        text: "File → Save as Project packs the original and editable work into one .silvergrain file. Open it on another Mac to pick up where you left off.",
        features: ["⌘S", "RAW settings", "Masks and brushwork", "Second exposure", "Titles and assets", "History and versions", "Export settings", "Open .etch and .intaglio", "Photo tools · strokes and guides", "Depth map and extra frames"],
      },
    ],
  },
  {
    id: "delivery", title: "Delivery",
    shots: [
      {
        id: "batch", title: "Batch export",
        text: "Grade a group of photographs together and retry just the files that failed.",
        features: ["Add multiple files", "Background RAW decoding", "Titles and watermark", "Progress per file", "Cancel and retry failed", "Export ZIP", "Export to folder"],
      },
      {
        id: "video", title: "Export a loop",
        text: "Turn an animated effect into a looping MP4 with the titles and watermark you choose.",
        features: ["H.264 support check", "3, 5, 8 or 12 seconds", "720p, 1080p or 4K", "24, 30 or 60 fps", "Include titles and watermark", "Render progress and cancel"],
      },
    ],
  },
  {
    id: "finish", title: "The finished print",
    shots: [
      {
        id: "draft", title: "Local drafts",
        text: "Resume the last autosaved edit on this device or forget the draft. Save a project to keep a separate copy you can move.",
        features: ["Local autosave", "Resume a draft", "Forget a draft", "Work offline", "Open project"],
      },
      {
        id: "export", title: "Export a photograph",
        text: "Inspect your export at 100%. Save a carousel with the original and edit, or fold one sheet of A4 into an eight-page Pocket Zine.",
        features: ["Preview export", "Save this file", "JPEG, lossless PNG, WebP", "PNG colour and range", "8 bit · sRGB", "16 bit · Display P3, HDR (Rec. 2020 PQ)", "Portfolio, web, client proofs", "Archive Lossless", "Scale 0.5× to 4×", "Quality · 2048 px copy", "Pocket Zine"],
      },
      {
        id: "local", title: "No AI",
        text: "From the first adjustment to the exported pixel, Silvergrain edits locally. Curves, colour transforms, masks and texture all come from maths. No model runs on your photograph.",
        features: ["No AI in the editing pipeline", "No cloud rendering", "Original preserved", "Editable settings"],
      },
    ],
  },
];
