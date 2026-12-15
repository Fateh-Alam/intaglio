# Render Parity Contract

Preview, comparison, proof, still export, batch and thumbnails share a canonical edit order. For standard SDR output the order is decode/orient, global geometry, a single linear-sRGB input transform (skipped for 16-bit linear RAW sources), ordered plates and mask expressions, global film/optical/bloom/halation/sharpen, sRGB display transform, optional double exposure and creative effects, then text/watermark in output coordinates. Tone curves and creative LUTs operate on display-encoded values inside the linear pipeline (encode, apply, decode) with extended range above 1.0.

At equal dimensions, each fixture must independently satisfy:

- PNG versus lossless preview readback: SSIM >= `0.9995`, mean CIEDE2000 <= `0.25`, p99 CIEDE2000 <= `0.75`.
- JPEG/WebP quality >= 90 versus pre-encode reference: SSIM >= `0.995`, mean CIEDE2000 <= `1.0`.
- Crop corners, mask boundaries, text baselines, and watermark anchors: <= `0.5` output pixel.
- Tile-edge regions use the same ordinary-image thresholds.

The automated equal-size fixture uses an actual WebGL preview readback and separately rendered/decoded PNG, JPEG, and WebP exports. The browser uses pinned jSquash WASM codecs including Rust PNG, MozJPEG, and libwebp. For the beta's quality-90-or-higher contract, MozJPEG uses maximum-quality 4:4:4 chroma and WebP uses lossless mode; this intentionally favors the perceptual gate over file size. File signatures and the published lossless/lossy thresholds are checked in both engines.

Large tiled WebGL JPEG exports above 16 MP use sequential 4:4:4 JPEG strips and restart markers to avoid a full stitch buffer. The forced tile-size fixture checks the same geometry, text and colour thresholds across strip joins. See [measurements](METAL_EXPORT_CHECKS.md).

The fixture enables geometry, LUT/domain handling, an adjustment plate, radial, linear, luminance, color-range, and brush masks, text, watermark, and deterministic grain. A forced 2-by-2 tile version exercises global UV mapping, overlap, crop, stitch, masks, grain, and overlays against the non-tiled reference. Both fixtures pass independently in Playwright Chromium and WebKit. Cached transparent overlay layers remove WebKit's otherwise context-dependent glyph-edge rasterization while keeping visible preview and export content on the same compositor.

Remaining fixture qualification covers the full neutral/gradient/high-dynamic-range/skin/saturated image matrix, each mask operator in isolation, bloom/halation, a 100-megapixel tiled stress run, overlay landmark extraction, cross-browser byte/perceptual comparison, and actual Safari. Playwright WebKit is local automated evidence; it is not real Safari or installed-PWA evidence.

Parity cannot detect an operation that is equally wrong in preview and export, so the probe also runs correctness gates against known results: a full-coverage neutral plate must be a no-op, a 17-point identity LUT must be a no-op (mean CIEDE2000 <= `0.25`), and an inverting master curve must reach the exported PNG (mean CIEDE2000 >= `20`).

## Native engine (Mac app)

The Mac app's native engine, `crates/etch-core` (WGSL on wgpu, Metal on macOS), must reproduce the web renderer. `tests/browser/native-parity.spec.ts` renders the shared cases in `app/native-parity/cases.json` on the fixture `public/parity/native-fixture.png` twice: with the web export pipeline at `/native-parity` (Chromium and WebKit), and with `etch-core` (`cargo run --example parity_cases`). It needs a Rust toolchain and a GPU, and skips without them. On macOS the Chromium comparison uses ANGLE Metal. The ordinary web render-contract tests still use the default browser backends.

WebGL stores half-float intermediate values. Etch uses f32 arithmetic and stores half-float working images between passes. They can round a channel one 8-bit step apart, and one step in one channel costs up to about 1 CIEDE2000 even on mid-grey (0.97 measured at rgb 128,128,128). An 8-bit channel cap is the wrong yardstick: on a near-black with a faint tint, OKLab hue is barely defined, so a mixer band edge can flip a channel by 7/255 there, yet that pixel measures ΔE 1.45, less visible than a 1/255 step on a mid-tone (ΔE 1.81 in the tint case). So the cross-engine bar is perceptual, per case: **every pixel** that differs by more than one 8-bit step has CIEDE2000 <= `2.0` (one step is the rounding floor, and on some dark saturated colours it alone measures ΔE 2.2), mean <= `0.25`, p99 <= `1.5`, SSIM >= `0.9995`. Cases that resample the photo (straighten, zoom, lens, keystone, anamorphic) allow ΔE `5` per pixel: the fixture's synthetic bands change ~220 levels within one texel, so a 1/20-texel difference in sample position moves that one pixel ~11 levels; their mean, p99 and SSIM bars are unchanged. God light shares that bar: its specular term raises a normal built from neighbour taps to the 32nd power, so the same sub-texel difference beside a hard edge is amplified ~32× (one pixel at ΔE 2.06 in Chromium; WebKit agrees with the native engine within 1/255). Where a resampled photo ends, a pixel can be inside for one renderer and outside for the other (Chromium and WebKit disagree there too); those are counted separately and must stay within a one-pixel outline.

Geometry parity needed two web fixes (2026-11-25). Photo textures are now marked sRGB, so the GPU decodes before filtering and rotation, lens correction, keystone and mipmapped previews blend in linear light; blending encoded values had darkened hard edges by up to ΔE 23. And the geometry pass now samples outside its in-photo test: inside the `if`, pixels on the photo's edge had no valid neighbours for mip selection, and WebKit drew a smear of the photo's average colour along straightened edges. Same-engine comparisons keep the stricter thresholds above.

Measured 2026-11-25 for every base develop control, tone curves (including an inverting curve), the eight-band color mixer, skin protection, three-way grading, creative LUTs, crop, straighten, lens distortion, keystone, anamorphic, adjustment layers with every mask kind (radial, linear, luminance, colour range, legacy kinds, brush; add/subtract/intersect; layer opacity; on a cropped photo) and combined edits, in both Chromium and WebKit: every pixel within 1/255 except a handful at 2/255 and one resampled hard-edge pixel at ΔE 3.96 (Chromium); mean CIEDE2000 <= 0.17, SSIM >= 0.99995.

Global passes, measured the same day: all 31 film looks plus a part-strength look, halation, bloom, vignette, chromatic aberration, anamorphic streaks, god light, grain, film border, sharpening (both signs), structure, and a stack of all of them over a local layer on a cropped photo. In both browsers every pixel is within 1/255, except god light's one amplified pixel above; mean CIEDE2000 <= 0.18. Porting them found two web bugs, both now fixed in the shared shader sources:

- **Grain differed by browser.** The grain hash was `fract(sin(x) * 43758.5)`, whose large-argument `sin` isn't the same on every GPU driver: WebKit's grain matched Metal's, and Chromium's didn't (up to 115/255 on one pixel). So a document's grain changed with the browser. Both engines now use the same integer PCG hash per output pixel, which is exact everywhere.
- **Film looks could black out the photo.** Looks use `pow()` and HSL, and a channel pushed below zero (a strongly saturated local layer, say) became NaN. On its own, a NaN pixel is one black dot, but halation and bloom blur it across the frame: the `global-stack` case rendered entirely black in WebKit and in the native engine (Chromium happened to produce no NaN there). Film looks now take non-negative input, and HSL saturation is bounded where its denominator reaches zero.

The SDR display pass converts linear color to sRGB. Live preview and export use the same triangular dither at the output pixel, including tiled web exports. Creative Effects receives the undithered encoded image to keep tone thresholds and palette quantization stable. It preserves source alpha. To regenerate the native effects from the web catalog, run `node scripts/gen-creative-wgsl.mjs` with Cargo available. Glyph cases supply the same canvas mask to both renderers. Dither and pixel sort read a bounded logical grid into Rust, then upload only the resulting effect texture.

The original 105 cross-engine cases passed on Apple M3 in Chromium with ANGLE Metal and in Playwright WebKit. All 11 Creative Effects cases and both RGB16 cases differ by at most one 8-bit step per channel. The native GPU suite also renders the entire 136-effect catalog and checks that every effect preserves source transparency. Chromium's SwiftShader path (`ETCH_PARITY_SOFTWARE=1`) still exceeds the pixel tolerance for Halftone, Chrome and the cropped effect stack. Its ordered dither, error diffusion and pixel sort fixtures match the native result byte for byte.

Each further pass ported to `etch-core` adds its cases to the same file, and every case except the neutral one must visibly change the photo, so a step that silently does nothing in both engines can't pass.

The native viewport suite checks source-pixel zoom beyond the default GPU texture limit, pans between two resident source tiles, compares tiled and full-frame spatial effects, and verifies that a selected mask tint stays aligned at zoom and leaves export pixels unchanged. The preview compositor keeps mask coverage separate from the image data used for exports and whole-photo scopes.

The comparison tests check the original within an edited crop, a snapshot divider at a panned 1:1 view, and clipping warnings confined to the edited side. A whole-photo readback captures the edited crop even when the viewport shows Before. The Versions workflow is also exercised in Chromium and WebKit with snapshot capture, a subsequent edit, and both sides of the split sampled from the framebuffer.

Two parity cases feed the same decoded linear RGB16 fixture to the web and Metal pipelines before and after an exposure lift. The native tests also check shadow detail below the 8-bit preview's quantization floor and pan through an RGB16 image that exceeds the GPU texture limit. The desktop IPC test verifies that chunked uploads preserve every source code and reject gaps before publishing the photo.

Saved serial grades are qualified with Film before and after Develop, scalar overrides, a disabled node, partial plate-stack opacity, and a reordered sequence of LUT, halation, bloom, optical, and sharpen passes. Reversing Film and Develop must visibly change the result. Native preview, scopes, and snapshots read the same ordered graph. The canonical graph keeps its fused shader, and eligible reordered color stages run together in their saved order while retaining the half-float boundaries.

Color-managed fixtures carry the macOS Display P3 and Adobe RGB (1998) profiles. The editor converts an imported RGB profile to its existing SDR sRGB working space. The original still carries its embedded profile. Native import uses relative colorimetric conversion and WebGL receives browser-converted sRGB codes before upload. The import cases require an absolute channel error of at most two codes, or three after the test grade, and keep the same mean, p99 and SSIM limits. Independent conversions can round differently in the shadows even when the resulting image meets those limits.

Bloom and halation measure blur against the unscaled cropped photo. Film grain uses the same photo-space cells at every scale and averages them where the viewport has less detail. `crates/etch-core/tests/post.rs` and the browser render contract compare half-size grain and half- and quarter-size glow against a reduced full-size render. The browser test also forces overlapping tiles for each of the three effects. In Safari 27.3 the largest mean channel error was 1.86 out of 255 across the scale fixtures, with 0.89 for grain. The tiled glow and grain cases all stayed below 0.02 mean CIEDE2000.

The spec also checks a correctness rule directly in the web renderer: the color mixer's luminance bands leave pure greys untouched. OKLab returns rounding noise as the "hue" of a grey, so before 2026-11-25 a luminance band could brighten or darken neutral pixels at random, and differently per GPU. Bands now fade in with chroma, reaching full strength at OKLab C = 0.02.

Inside the crate, `cargo test` also checks each WGSL pass against its CPU twin (`reference.rs`) within 1/255, and that default settings leave a photo untouched.

## Local detail and inspection

Both renderers read the neighbourhood before a layer's colour adjustments. Mask coverage comes from the original layer input. The final blend respects coverage, visibility and layer opacity. Local sharpening, clarity and noise reduction start at zero independently of global detail. The global detail stage remains in the saved graph's Sharpen slot. At its standard position it also affects added grain.

The noise filter averages a 3×3 neighbourhood in linear RGB, downweighting distant colours, diagonals and transparent pixels. Clarity samples 0.5% of the full cropped width and height. Tile margins accumulate across enabled layers, global detail and glow. The native shader performs local detail in the plate draw and skips the neighbourhood for uncovered pixels. The WebGL path reuses its sharpening pass before the plate. WebGPU shares the native plate shader. Both keep the same half-float boundary.

Focus peaking marks high local luminance contrast in mint at the current preview scale. A high-contrast edge can come from noise or a creative effect. It does not measure lens focus. Use P to toggle it and Z to check at 100%. It is a preview aid and stays out of the original side, image samples, projects and exports. Clipping warnings take priority.

Normal Mac updates wait for a submission acknowledgement. Only explicit measurement requests wait for the GPU and report a completion time. The editor redraws when the window regains visibility. A submitted frame alone does not measure display latency.

The local suite has 130 shared cases including twelve Photography layers, masked parallel and layer grades, five detail cases, two double exposures, film stock response, a masked Studio effect, a depth-limited light curve and an object intersection. It also checks a forced tiled PNG against a full-frame render, a panned 1:1 Metal tile against the full photo, edge preservation on a noisy patch, unchanged pixels outside the mask, zero opacity, before/after peaking, control resets and sample isolation.

## Metal export and browser acceleration

The Mac worker takes the source, ordered grade, effect assets, output size, profile and transparent title layer. It uses original-resolution source windows for final tiles. Native JPEG and PNG use Rust encoders. WebP uses the existing shared encoder. Wide PNG uses a linear half-float handoff with a separate finishing transform. Check the P3 ICC profile or PQ cICP signalling and decoded highlight values in addition to SDR image comparisons.

WebGPU shares WGSL development, mipmap, plate, film, optical, creative and raster passes with Metal for compatible live edits and exports. The parity runner records which renderer served each case and checks representative accelerated controls when a device is available. Set `SILVERGRAIN_REQUIRE_WEBGPU=1` to require acceleration. All backends use the same existing pixel limits. See [processing and measurements](SILVERGRAIN_PROCESSING.md) for availability and scope.

## Reproducing the Firebird export check

Use the bundled Firebird at 2× (4000 × 5000), with Halation 0.40, threshold 0.65 and radius 1.55. This is a controlled test recipe. The original edited JPEG contains no recoverable slider settings.

* Run `node scripts/check-firebird-export.mjs --save` to compare the decoded JPEG with independently rendered views of the wheel and tile boundaries.
* On a Metal Mac, run `cargo test --manifest-path src-tauri/Cargo.toml firebird_2x_halation -- --ignored --nocapture` to compare tiled and single-frame output. Set `SG_FIREBIRD_JPEG` to a temporary output path to keep a JPEG.
* Run the export-inspection and slider-precision Playwright specs against both interfaces. The inspection checks a scale change, the device-pixel view and the SHA-256 of the file saved from preview.

A 2048 px padded tile at 2× can produce a 256 px glow buffer, matching the old initial allocation. Sampling steps must be correct even when the buffer never resizes. Keep the sampling grid anchored to the entire image. With 116 px margins the 1816 px interior is a useful regression case. Move the padded origin eight pixels and compare the same visible region. The content should stay fixed. A reduced live view can still average out grain or other fine detail. Check those at 100% in Preview export.

## Photograph control checks

Use a Metal Mac with hardware-accelerated Chromium. From the repository root, run the following commands in one shell.

```sh
trial=$(mktemp -d)
node scripts/prepare-public-runtime.mjs
node scripts/check-photo-controls.mjs "$trial"
node scripts/verify-photo-controls.mjs "$trial"
node scripts/photo-gallery.mjs "$trial" "$trial/gallery"
node scripts/check-photo-tools.mjs --save
node scripts/check-photo-selections.mjs
node scripts/check-photo-finishing.mjs --save
```

Open `gallery/index.html` locally. The gallery uses WebP previews. The measurements come from uncompressed 8-bit RGBA readbacks of the same 288 px long-edge photographs. Press B to compare with an earlier run if you supplied its directory as the final optional gallery argument. Use a fresh directory for each run. A full run also retains native frame buffers, so allow several GB of scratch space.

Each control starts with its reference settings, including any parent effect required to make it visible. Each photo has its own lighting and colour range. A yellow hue slider may do nothing to Blue hour. The verifier flags a missing response across all three photos, an unexpected WebGPU fallback, a mean difference above one RGB level, or a large loss of shadow detail in the Press 400 and Grain probes. A custom grading graph uses WebGL in the browser. The double exposure checks use Aurora over Firebird, Firebird over Blue hour and Blue hour over Aurora. They compare the whole image, luminance and radial mask modes independently. Every masked effect must preserve the bottom-right patch outside the radial plate to within one channel level of neutral. The node checks apply the same exposure and LUT in both orders and exercise bypass separately.

The finishing run saves real browser exports at up to 512 px. It checks crop geometry against the original coordinates, title placement and spacing, watermark and cinema bars, and whole-frame versus tiled PNG and JPEG output. Use its local index to inspect the files. The horizon guide is synthetic.

Read `comparisons.json` in descending order of the proportion of RGB samples differing from Metal by more than four code values. Check the peak as well as the mean. The coarse Film Grain check subtracts the source red channel and looks at adjacent residuals. Flat, square blocks previously left more than three quarters of neighbouring residuals within one code value. The compact samples must stay below half. Twelve texture and pattern checks, including the fractional grid on Aurora, require fewer than one in a thousand channels to exceed four levels of error. Six additional probes at exact cell boundaries tighten this to one in ten thousand. Threshold patterns can move a small number of high-contrast dots while a frame average remains low. The review covers the photographic effects in isolation. Use the full-size export checks above for seams and the separate camera checks for input profiles, HDR and RAW development.

For faster development, `PHOTO_FILTER='^film[.]|^recipe[.]'` selects the film trials. `PHOTO_EDGE` changes the maximum sample edge. The verifier expects the full catalogue and default image sizes. For an original-size spot check use `PHOTO_EDGE=2500 PHOTO_FILTER='^(structure|grain|fx[.]mosaic[.]detail|look[.]injection-molded)$' node scripts/check-photo-controls.mjs "$(mktemp -d)"`. The harness caps the batch transfer to 32 MiB, with a minimum of one complete frame. Inspect `index.json` for filtered runs. The separate photo-tools run uses 320 px studies and constructs depth, negative, focus and exposure inputs from the samples. Selection sheets show before and after overlays on the three originals. The depth range test uses a generated ramp. The Firebird road test measures two rectangular regions and checks that a background stroke excludes the road while preserving the dark car.

## Compare the visible image with a decoded export

Balanced and Quality first respond at screen resolution. After 280 ms without input they develop a larger crop and filter the finished result for display. Processing a smaller source first can lose a bright point that triggers halation, change the input to a mask, or give grain a different scale. The web loupe reuses the full settled frame while panning below 1:1. Native EDR filtering keeps the finished frame in linear half-float. The SDR comparison uses encoded RGB values.

On desktop, Balanced allows 8 × 1024² working pixels and Quality allows 12 × 1024². The touch web path stops at 2 × 1024². The GPU edge limit also applies. Draft skips refinement. The loupe keeps its interactive tile if rendering a whole frame would reduce detail. Above the budget, at non-integral display scales, during mask inspection or with an oversized proxy, expect some differences. A scaled export may sample detail at a different size. Use the output proof to check the chosen scale and codec.

Run these commands in a prepared checkout with GPU access. The directory is optional and keeps the measurements and three-panel comparison images.

```sh
node scripts/prepare-public-runtime.mjs
proof=$(mktemp -d)
node scripts/check-live-export.mjs "$proof"
WEBKIT=1 node scripts/check-live-export.mjs "$proof"
```

The check mounts the actual ImagePlane and interrupts a pending high-quality frame with a new edit. It captures Draft and settled Balanced, exports the same crop with ExportEngine, decodes the PNG and independently averages 2 × 2 or 4 × 4 pixel blocks. The panels show those three images in that order. Firebird also runs at an off-centre zoom. Each case verifies the requested backend for settled display and export. A reduction must stay below half a channel level on average and within one level at every RGB sample. The checks use opaque samples and integer reductions to isolate rendering from interpolation, OS colour management and lossy encoding.

For Mac profile verification, run `cargo test --manifest-path src-tauri/Cargo.toml --lib metal_export::tests -- --test-threads=1`. The translucent title test reads back saved sRGB, Display P3 and BT.2020 PQ bytes and compares the brightness of a white watermark and a black scrim. It complements the native viewport tests, which compare against Metal output before encoding.
