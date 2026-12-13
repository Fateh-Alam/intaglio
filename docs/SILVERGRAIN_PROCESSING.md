# Silvergrain on Mac and the web

The photo, grade and mask data stay on the device. The editor requires no AI model or inference service. Build the desktop editor and website from the same checkout. Each application checks GPU capabilities at runtime.

## Practice photographs

Use **Browse sample photos** on the opening screen or under **File** after the current edit is saved locally. The new session keeps each original separate. Close the picker to return to your saved edits. The original Firebird shortcut remains available. The direct editor link is /editor?sample=photos.

* **Blue hour** is the supplied 420 × 280 PNG, an ImageIO conversion of a Canon EOS 5D Mark II frame from rawsamples.ch via rawpy. Reduced from the original for practice. [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Keep this preview noncommercial. Verify any additional distribution rights before a commercial release.
* **Firebird** is the existing 2,000 × 2,500 Silvergrain JPEG.
* **Aurora** is the supplied 570 × 375 camera JPEG. Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center. ISS030-E-122639. [Astronaut Photography of Earth](https://eol.jsc.nasa.gov/FAQ/). Double Exposure uses this as its practice overlay, or Firebird if Aurora is already open.

For verification see [camera inputs](CAMERA_CHECKS.md), [large exports](METAL_EXPORT_CHECKS.md), [24 MP frequency separation](PHOTO_WORKER_CHECKS.md) and [save and update checks](PREVIEW_RELEASE_CHECKS.md).

## Try the tools

1. Open the bundled sample. Choose **Masks → Object mask**. Mark the car with Foreground and the road with Background. Option temporarily excludes an area. Increase Edge snapping to prevent spill. For hair, mark both sides of the edge and try Refine hair. Check the red preview, apply, then paint or erase remaining gaps.
2. Try **Depth mask**. On Mac, **Read depth from photo** looks for embedded depth or disparity. Both editors accept an aligned grayscale map of the uncropped photo. White represents near objects. Click a distance and adjust both limits, falloff or inversion.
3. With an existing mask selected, choose **Intersect**. Two areas at half strength leave 25% in the overlap. Change subsequent parts between Add, Subtract and Intersect. The selection dialog previews the new part before combination.
4. Choose **Tone Curve → Light only** on the mask to change lightness while preserving channel ratios. Press **O** in Masks to hide coverage, **Z** for 100% and **P** for focus peaking. The mint edges indicate strong contrast, including noise.
5. In a creative effect, use **Apply to** to reuse the same mask. In **Grade → Graph**, select a stage to set its opacity or Node mask. Serial steps edit the previous result. Parallel adds the change from a common input. Layer blends another treatment of that input over the preceding result. Mixing works with adjacent steps. The graph does not support arbitrary connections.
6. Choose **Grade → Scopes** for waveforms, RGB parade, histogram or vectorscope. **Check every pixel** measures the entire edited crop. A later edit restores live sampling. On Mac, **HDR · BT.2020 PQ** measures the linear render before encoding. The counts use the highest channel and separate highlights above 203 nits, values at or above 1,000 nits and the 10,000-nit PQ ceiling. Titles, watermarks and fully transparent pixels are excluded.
7. On Mac, choose **Edit → Detail → Extended range preview**. Use **Export → PNG → PNG colour and range** for sRGB, 16-bit Display P3 or 16-bit Rec. 2020 PQ. Single and batch output share the selection. The social carousel stays sRGB.
8. On a supported camera file, open **RAW development**. Keep As-shot white balance or choose kelvin and tint. Adjust sensor exposure and compare Camera default, Clip and Recover. Develop RAW reads the original again. Save the project to keep the interpretation.

## Photography effects

In Effects → Individual effects, choose Photography. The shortcuts open Film, Halation, Double Exposure and Text. The other twelve choices add an editable layer to the stack. Each layer has opacity, ordering, mask selection and a bypass. Type “frames” to reach Studio Frame, or “black and white” for the monochrome filter. The older character-based Noir recipe is now called ASCII Noir.

Glow diffuses a broader range of tones than Bloom. Retrolux adds wear and an edge leak. Vintage simulates a faded print. Black & White has a color filter. HDR Scape compresses local contrast in one SDR image. Drama increases structure. Noir adds contrast and grain. Grunge textures the image with stained paper. These are Silvergrain interpretations. For actual PQ output from several exposures use Photo tools. Studio Frame works within the existing canvas. Double Exposure prepares the second image at up to 4,096 pixels on its long edge.

## Making a new file

Choose **Edit → Photo tools** or press **⌘K** or **Ctrl+K** and search for a task. Try “bokeh”, “clone” or “straighten”. The dialog works on the original before the current edit stack. Compare with Before, reset the current operation or save a separate copy. Escape returns to the previous panel. Open the copy to edit it further. These operations run locally in a worker. Each tool remembers its own settings, sample points, strokes and guides. Local recovery and Save project include the depth map and extra frames. A shared frame is stored once. Remove the final reference to leave it out of the next save. Reset tool clears just the selected operation. Reusable looks omit all of this per-photo work.

| Tool | How to use it | Limits |
| --- | --- | --- |
| Healing & cloning | Sample a clean patch and paint over the distraction. Option-click to sample again. | Healing matches the surrounding colour. Cloning copies the sampled texture. Use short strokes near strong edges. |
| Frequency separation | Select the radius, change texture independently of base colour and brightness. | A smoothed low-frequency image and its residual are recombined into one output. |
| Depth lens blur | Select a saved depth mask or an aligned map. Pick a focal distance, then adjust aperture, bokeh and bloom. | Real depth data is required. A sampled aperture can show artefacts along fine occlusions. |
| Perspective | Mark four corners clockwise from top left. | Rectifies a plane to the output rectangle. The rectangle retains the original aspect ratio. |
| Film negative | Select colour or monochrome. Sample the clear film border or use the automatic base. | Check the scan for clipped channels first. |
| Exposure merge | Add evenly spaced exposures and set their EV spacing. The darkest frame is identified automatically. | Use same-size photos. Reduce ghosts favours the open photo where midtones move between exposures. The preview compresses the highlights. Save HDR writes 16-bit BT.2020 PQ with cICP. |
| Focus stack | Add matching frames at different focal distances. | Local Laplacian contrast guides the blend. Moving subjects, rotation and parallax can leave seams. |

Auto-align frames estimates translation and a uniform scale change of up to 5% relative to the open photo. It uses gradient directions to tolerate exposure changes. Pixels outside an aligned frame contribute no weight. A low-confidence estimate leaves the frame in place and reports a warning. Use a tripod for rotation, parallax or scenes with little detail.

Photo tools preview on an 8-bit, 920-pixel proxy. For Save copy, developed RAW uses the linear RGB16 working buffer and converts to encoded sRGB16. Noninterlaced 16-bit grayscale or RGB PNGs, including alpha, decode in the worker. The PNG path accepts untagged or standard sRGB sources and rejects unsupported profiles including iCCP, P3 and PQ. Additional frames can be PNG, JPEG or WebP. A stack with any supported high-bit-depth input produces an sRGB16 PNG. Otherwise canvas inputs and ordinary output are 8-bit. Additional memory checks can reduce the 48 MP per-frame limit. The worker runs locally and cancellation terminates it. No saved project data is changed.

## Processing and limits

| Task | Implementation | Boundary |
| --- | --- | --- |
| Selection | Connected colour and gradient tests with foreground and background seeds and partial coverage along fine edges. Results become an editable brush base. Depth retains the original range data. | The starting field is at most 1,536 pixels on its long edge. Similar colours that touch may need more strokes. |
| Mac editing | Metal via wgpu. Film stocks, transformed double exposures, luminance keys, masked creative blends, ordered dithering, error diffusion and pixel sorting run on the GPU. | Error diffusion carries state in scan order between bounded dispatches. The second exposure has a 4,096-pixel long-edge limit. |
| RAW | On Mac, supported new files use Apple RAW with a Metal-backed Core Image context. The editor receives linear RGB16. | Support for highlight controls depends on the decoder. Unsupported cameras or controls, older LibRaw projects and the browser use bundled LibRaw. The native result crosses the webview bridge. |
| Still and batch | A native worker renders the original in padded tiles with cancellation between tiles. Text and watermarks use output coordinates. Rust encodes JPEG and PNG. The existing WebP encoder receives Metal pixels. | The native renderer caps output at 150 MP. Full-frame creative and double-exposure passes have a 40 MP budget and device texture limits. Unsupported SDR jobs can fall back to WebGL. A requested wide profile fails visibly if unavailable. |
| Scopes | Metal counts directly on rendered tiles. WebGPU shares the compute kernel and falls back to the CPU. | Mac supports SDR and PQ. Browser full checks measure a decoded SDR export. |
| Wide output | Supported RGB matrix ICC sources and BT.2020 PQ PNGs decode to extended linear half floats on Mac. Display P3 embeds an ICC profile. HDR PNG uses full-range PQ with a cICP chunk and 203-nit reference white. | Camera development is bounded to linear RGB16. Complex ICC profiles may need conversion. Double exposure, creative effects and inspection aids are display-referred. Check files in a colour-managed HDR viewer. |
| Browser | Compatible live edits and full-size exports use shared WGSL, including development, detail, film, optics, creative effects and second exposures. WebKit stages the live frame for presentation. | The editor retains WebGL 2 for unsupported devices, touch, RAW, custom grades, some mask and inspection modes and resized exports. The WebGPU path has a 32 MP and device texture limit. |

## Local checks on Apple M3

The combined preview additionally compares all twelve Photography layers with the native renderer. Chromium and WebKit each passed the 130-case suite, using WebGPU for 120 cases and WebGL for ten. A separate 16-bit PNG stack in both browsers preserved every input sample through the downloaded file. A synthetic 6,000 × 4,000 pair with an exposure change recovered a 198-pixel horizontal and −100-pixel vertical shift to within 0.25 pixel. These tests measure pixels, not frame rate.

The earlier optimized QA app routed all 118 shared export cases to Metal. Chromium and WebKit each passed all 118 numerical comparisons. Each used WebGPU for 108 and WebGL for 10. A live browser check also measured a visible change after moving Exposure. These are fixture counts. They do not predict how often a photographer will encounter a fallback.

The Mac measured all 5,000,000 pixels of the sample in SDR and a live PQ sample of 838,656 pixels. The clipping test independently decodes a downloaded PNG. A generated portrait JPEG supplied a 320 × 240 disparity plane. File checks covered saturated P3 red and green through Metal, embedded ICC data, the PQ signal metadata and a one-stop highlight above reference white. The Mac reported a presented extended-range frame. Physical display luminance was not measured.

The [public rawpy test samples](https://github.com/letmaik/rawpy/tree/main/test) opened at 4,256 × 2,832 (Nikon D3S), 4,928 × 3,280 (Nikon D4) and 5,616 × 3,744 (Canon EOS 5D Mark II). The tests checked camera temperature and tint and compared pixel values from Recover and Clip at fixed white balance. Changes in all three files confirm that the decoder responds. This is not a calibrated colour assessment. A generated 512 × 384 Bayer DNG also passed.

### Interactive rendering

A release QA window loaded a 6,000 × 4,000 JPEG made from the demo and displayed a fitted preview. Per edit, six warm-ups preceded 30 sequential exposure changes. These measurements cover one complete visible run. An earlier attempt lost the window. The native timer includes GPU completion. The JavaScript timer brackets the viewport request and reply. Neither measures physical presentation latency, the original pointer event or rendering every source pixel at 100%.

| Edit | Native p50 / p95 | Request and reply p50 / p95 |
| --- | ---: | ---: |
| Exposure, contrast and vibrance | 7.57 / 8.54 ms | 8 / 9 ms |
| Film stock and grain | 7.21 / 8.03 ms | 8 / 9 ms |
| Pixel sorting and ordered dithering | 2.91 / 5.88 ms | 4 / 6 ms |

### Complete exports

The same size of demo JPEG was read from disk for each export. Timings include decoding, proxy preparation, Metal processing with a film stock, readback, conversion, encoding and a synchronous file write. Engine initialization, webview transfer and file picker time are excluded.

| Output | Elapsed |
| --- | ---: |
| JPEG, first render | 699 ms |
| JPEG, two warm renders | 305 ms each |
| 16-bit Display P3 PNG | 951 ms |
| 16-bit BT.2020 PQ PNG | 1,359 ms |

```sh
cargo test --release --manifest-path src-tauri/Cargo.toml --lib complete_exports -- --ignored --nocapture
```

### Earlier preview measurements

A separate debug build ran the bundled photo at 100% with a radial mask, local detail and focus peaking. Four batches of 50 redraws took a median of 169.5 ms per batch when each redraw waited for completion and 129 ms per batch when only the last frame waited. The measurement bypasses slider events and excludes two runs where the visible window was lost. It measures redraw throughput. Input-to-display latency still needs its own test.

### Large image measurements

Three separate optimized test processes per size, with warmed shaders, rendered alternating one-pixel stripes. Each process checked the first two and last pixels in every tile row. The figures below use median stage times and the highest process footprint from macOS `time -l`, in decimal MB.

| Input | Source upload or preview preparation | Metal render and tile readback | Peak process footprint |
| --- | ---: | ---: | ---: |
| 6,000 × 4,000 | 11 ms | 49 ms | 649 MB |
| 10,000 × 10,000 | 323 ms | 546 ms | 843 MB |

These are neutral synthetic frames. The timings exclude file decode, overlays, encoding, transfer to the webview and saving. Other work was running on the Mac. The figures establish that the engine renders the original pixels at these sizes. An end-to-end speed comparison needs matched camera originals, a WebGL baseline and the same output settings.

Run the two memory-intensive checks separately from the default suite.

```sh
cargo test --release --manifest-path crates/etch-core/Cargo.toml --test finishing large_ -- --ignored --test-threads=1 --nocapture
```

See [the render contract](RENDER_PARITY.md) for the colour and image comparison criteria.
