# Metal export checks

## Local run on 13 December 2026

An 8 GB Apple M3 Mac running macOS 27.3 (26C60) completed three serial runs per case. Rust 1.100.0 built the optimized desktop library tests with the repository’s release settings. The renderer selected only Metal. No webview or network was involved.

Each measurement starts with a JPEG on disk. It includes the file read, decoding, upload or proxy preparation, Metal processing, readback, JPEG encoding, release of export images, the native folder writer and an explicit file sync. The batch timer spans two consecutive exports using the same renderer. Each process starts a fresh renderer before the first timer. The OS file cache and compiled shader caches remain enabled. No deliberate cache flush was attempted.

The source is the bundled demo resized to the target dimensions, with a horizontally mirrored second frame. The square 100 MP test stretches the photo. These fixtures exercise file size and rendering load. They cannot establish camera fidelity, RAW processing performance or the cost of encoding fine natural detail from a 100 MP camera. The files are sRGB JPEGs at quality 95, with brightness 0.35, contrast 0.12, vibrance 0.21 and Kodak Portra 400 at half strength. Output keeps original pixel dimensions.

### JPEG files

Times are medians across three processes in milliseconds. Memory columns show the largest value among the three processes in decimal MB, recorded by macOS `/usr/bin/time -l`. Each process also reopened and decoded the outputs to verify dimensions and checked the JPEG end markers. File verification takes place outside the export timers and contributes to process memory.

| Dimensions | First export | Batch A | Batch B | Two-file batch | Peak footprint | Peak RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 6,000 × 4,000 | 425.3 | 322.4 | 315.3 | 645.3 | 820.2 | 460.6 |
| 10,000 × 10,000 | 1,682.3 | 1,609.6 | 1,439.4 | 3,049.1 | 1,677.5 | 1,327.9 |

The first 24 MP export ranged from 319 to 721 ms. The first 100 MP export ranged from 1,561 to 1,703 ms. Batch times ranged from 636 to 650 ms and from 2,871 to 3,786 ms respectively. Each column has its own median. The two median frame times need not sum to the median batch time. The 24 MP JPEGs were 4,356,545 and 4,356,648 bytes. The 100 MP JPEGs were 13,080,840 and 13,082,086 bytes.

### Cancellation and recovery

All six cancellation attempts passed. Each process first wrote A and then cancelled B through the native `metal_cancel` command immediately after its first tile reached the CPU. The test-only callback ran at a deterministic tile boundary. Each attempt returned the expected cancellation error, left one complete and byte-identical prior file and left no partial file. Each subsequent two-frame batch wrote separate, full-size files under collision-safe names. The first batch image matched A byte for byte and the second differed.

The first tile arrived after a median 105 ms for 24 MP and 473 ms for 100 MP. A cancellation button may have to wait for a current decode, GPU submission or encoding pass. This test cannot establish user-visible cancellation latency or recovery from a power failure or full disk.

### Pixel sorting and dithering

A separate 24 MP process exported the same photo and grade four times in this order. Each creative pass was checked for an active layer and distinct, decodable JPEG output.

| Pass | Median export, ms | Range, ms |
| --- | ---: | ---: |
| Grade only | 324.4 | 318.9–539.9 |
| Pixel sort | 323.6 | 317.9–1,330.5 |
| Bayer 8 × 8 | 275.6 | 265.6–431.5 |
| Floyd–Steinberg diffusion | 412.0 | 407.3–492.6 |

Peak process footprint for these four-file runs reached 1,462.1 MB. Each timing includes JPEG encoding. Output compressibility, fixed test order and shader caching all affect the times. The figures cannot isolate the cost of a shader.

The current native code draws the logical grid directly to a GPU texture in `crates/etch-core/src/engine.rs`. `engine/raster.rs` dispatches the compute shader in `public/engine/raster.wgsl` for sorting, dithering and diffusion. The CPU prepares small palette, threshold and dispatch tables in `creative_raster.rs`. The logical grid and diffusion error buffers stay on the GPU. The creative effect uses a reduced logical grid within the full-resolution output.

**Size limit.** Native creative layers and double exposures request a full-frame surface. The export guard in `crates/etch-core/src/engine/export.rs` rejects a full-frame surface over 40 million pixels. The 100 MP result above covers the tiled film grade. It does not qualify 100 MP creative layers, double exposures or wide-colour PNGs.

## Repeat locally

Run from the repository root on macOS with installed dependencies and the desktop build prerequisites. The fixture helper resolves Sharp from the installed Next package. It writes only new files. Run the large checks serially and leave memory available for the GPU.

```sh
set -e
export CARGO_BUILD_JOBS=2
export SG_EXPORT_FIXTURES="$(mktemp -d)"
node scripts/metal-export-fixtures.mjs "$SG_EXPORT_FIXTURES"
cargo test --release --manifest-path src-tauri/Cargo.toml --lib --no-run --color never \
  > "$SG_EXPORT_FIXTURES/build.log" 2>&1
binary=$(sed -n 's/.*Executable unittests .*[(]\(.*\)[)]$/\1/p' "$SG_EXPORT_FIXTURES/build.log")
test -x "$binary"
for run in 1 2 3
do
  for check in disk_24_mp disk_100_mp raster_24_mp
  do
    log="$SG_EXPORT_FIXTURES/$check-$run.log"
    /usr/bin/time -l "$binary" --ignored --test-threads=1 --exact \
      "metal_export::checks::$check" --nocapture > "$log" 2>&1
    grep -q '1 passed' "$log"
    grep -E 'MP |resident set|footprint|test result' "$log"
  done
done
printf 'Fixtures and logs in %s\n' "$SG_EXPORT_FIXTURES"
```

The test removes its own successful outputs. Keep the inputs and logs for matching browser runs. The A files in this run had SHA-256 hashes `a6a185adf5609db856da4368fb671c17068e6b9595e08a02e3b9bed3be67ef5c` (24 MP) and `dddd5cc321155d0bb39e16ba4f4fe89213ca889635ddccb3c05a45b4ecf81581` (100 MP).

These are native worker and file writer measurements for a local build. The harness bypasses the webview bridge, folder picker and browser-side batch orchestration. It supplies the same file writer used by the native batch command and adds a sync before each timer ends. It does not measure interface responsiveness, establish a browser speedup or certify a distributed build.

## WebGL checks on the same Mac

The browser harness bundles the local `ExportEngine`, texture loader and editor defaults with esbuild. Playwright provides the page, JavaScript and local MozJPEG module without a server. It hides `navigator.gpu` to force WebGL. Chromium 151.0.7922.34 selected WebGL via ANGLE on the Apple M3 Metal renderer. The WebGL texture limit reported by the driver was 16,384 pixels per side. This uses the production browser rendering and encoding code on a minimal page.

### Historical full-canvas encoding

These measurements predate the banded JPEG path. The run used the exact same JPEG A and B inputs, dimensions, film settings and **requested** quality 95 as the native tests. The browser code in [wasmCodecs.ts](../app/editor/render/wasmCodecs.ts) converts requests of 90 or higher to MozJPEG quality 100 and enables progressive coding, 4:4:4 chroma and trellis optimization. The native JPEG encoder receives 95 directly. The different encoders produce different files. Timings here cannot isolate GPU speed or prove a Metal speedup at matched encoding quality.

| 24 MP output | Load through encoded blob | Load through synced download | JPEG bytes |
| --- | ---: | ---: | ---: |
| First A | 14.909 s | 15.516 s | 11,399,847 |
| Batch A | 16.337 s | 16.427 s | 11,399,847 |
| Batch B | 12.537 s | 12.579 s | 11,398,085 |

The two-file batch took **29.013 s**. These are single observations. The input files were selected before the timer. The inner timer begins before loading the image texture and includes browser decoding, WebGL processing and WASM encoding. The outer timer also covers the Playwright round trip, download, copy and file sync. The batch runs two independent export engines sequentially, as in the editor. It omits folder interaction, hashing, the manifest and ZIP assembly. All three files passed JPEG end-marker, metadata and thumbnail decode checks at 6,000 × 4,000. Both A outputs were byte-identical. The B output differed.

**The former whole-canvas path stopped at 100 MP.** The single-file check loaded the 10,000 × 10,000 source, selected WebGL and requested the MozJPEG encoder. The test guard closed Chromium when macOS reported 24% free memory and 2,699 MB of swap in use. The download directory stayed empty. A single-file retest using the revised encoder is below. The guard exists only in the benchmark. Browser memory spans multiple processes and was not measured as a comparable peak footprint.

### Banded JPEG encoding

The current desktop WebGL export path uses horizontal bands for tiled JPEGs above 16 million pixels. Each band spans the width of the photo and at most 256 rows. Four 8-bit channels at 6,000 × 256 need about 6.1 MB per uncompressed band buffer, compared with 96 MB for the same channels at 6,000 × 4,000. The complete source texture, compressed output and rendering workspaces still consume additional memory. These sizes describe individual buffers. They do not measure total process memory.

The [band encoder](../app/editor/render/jpegBands.ts) preserves 4:4:4 chroma and maps requested quality 95 to 100. It writes a single sequential JPEG scan with a restart marker between bands. This lets the decoder restart the colour component predictors at each join. Independent tests compare every decoded strip against separate encodes and verify reconstruction across odd dimensions, marker wraparound and incomplete rows. The 100 MP banded path has not been measured.

A single guarded 24 MP WebGL export of A took **7.761 s** through the encoded blob and **7.813 s** through the synced download. The 15,636,152-byte JPEG decoded at the expected 6,000 × 4,000 dimensions with sequential 4:4:4 coding. All 15 restart markers followed the expected order. The restart interval covered 24,000 minimum coded units, corresponding to 256 rows. The final band contained 160 rows.

The banded file was 37.2% larger than the historical progressive JPEG. This one export finished sooner. File size, timing and coding settings all changed, so one pair cannot establish a general speedup. At 750 × 500, the two decoded thumbnails differed by an average of 0.10 and a maximum of 2 per RGB channel on a 0–255 scale. A second guarded test of the new path completed one 100 MP JPEG on the same 8 GB M3. Chromium 151 with ANGLE Metal WebGL took 27.044 s through encoding and 27.225 s through a synced download. The decoded file was 10,000 × 10,000 (55,218,393 bytes), sequential 4:4:4, with a 40,000 MCU interval and all 39 restart markers in order. This checks structure and dimensions. Full-resolution visual parity, peak browser process memory and a 100 MP browser batch remain unverified.

To repeat a single current 24 MP export with the generated fixtures and Playwright Chromium installed, use `node scripts/bench-webgl-export.mjs 24 --single` in the same shell. Omit `--single` for one first export followed by a sequential pair. The script leaves the files in a new directory under `SG_EXPORT_FIXTURES`. The optional macOS `100` argument runs one file only. On macOS the script checks initial headroom and stops the benchmark if available memory drops below 25% or swap use grows by 768 MB. Use a higher-memory Mac for 100 MP and run one job at a time.
