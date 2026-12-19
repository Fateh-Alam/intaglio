# Camera checks

Local measurements on 13 December 2026 using Apple M3, Node 24.1.0, Apple RAW 7/8 and the bundled libraw-wasm 1.6.0 worker in Chromium. The camera checks are opt-in. The app needs neither test data nor an external service.

## Local sample picker

The free release candidate offers exactly three photographs. It preserves both supplied files byte-for-byte, alongside the existing Firebird.

| Photograph | Source and use |
|---|---|
| [Firebird](../public/demo.jpg) | Existing Silvergrain sample. |
| [Aurora](../public/samples/aurora.jpg) | Supplied 570 × 375 JPEG thumbnail from NASA image [ISS030-E-122639](https://github.com/letmaik/rawpy/blob/main/test/iss030e122639.NEF), via rawpy. [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) applies. |
| [Blue hour](../public/samples/blue-hour.png) | Supplied 420 × 280 PNG. The Canon EOS 5D Mark II preproduction original from rawsamples.ch via [rawpy](https://github.com/letmaik/rawpy/blob/main/test/README.txt) was converted and resized with macOS ImageIO. This derivative retains [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), including attribution, noncommercial and share-alike terms. Keep the credit and licence with the sample. Review distribution rights before charging for a release. |

All RAW originals and the iPhone depth fixture remain external to the app. The three sample images are ordinary photographs for editing. To test RAW development or embedded depth, supply separate camera originals.

## Reproduce on a Mac

Use a checkout with dependencies installed, Xcode command-line tools, a Metal device and Playwright Chromium. Keep the external test fixtures outside the checkout. The script loads only the paths you pass, intercepts browser requests locally and removes its temporary executable and pixel packet. It prints camera and capture details, so review the output before sharing logs.

```sh
node scripts/prepare-public-runtime.mjs
pnpm exec vitest run tests/unit/rawDecoder.test.ts
node scripts/check-camera.mjs /path/to/iss030e122639.NEF /path/to/iss042e297200.NEF \
  /path/to/RAW_CANON_5DMARK2_PREPROD.CR2 /path/to/pug.heic
```

The test builds [a native harness](../scripts/camera-reference.m) against the app's Objective-C decoder. It also bundles [the actual web adapter](../app/lib/rawDecoder.ts) and uses the prepared LibRaw worker. The two paths run sequentially. Each camera file gets two as-shot developments, custom white balance at 4200 K and tint +5, and the same custom settings with Recover and Clip. LibRaw makes one additional pass using the saved legacy settings. A run should print one JSON record per file and exit successfully. Check the reported colour and clipping values as well as the exit code.

### Public test originals

These checks used the [rawpy test collection](https://github.com/letmaik/rawpy/tree/main/test) and the [Pillow-Heif contributors’ depth example](https://github.com/bigcat88/pillow_heif#accessing-depth-images). The checksums below identify the external test originals.

| Original | Source and attribution | SHA-256 |
|---|---|---|
| [iss030e122639.NEF](https://github.com/letmaik/rawpy/blob/main/test/iss030e122639.NEF) | NASA, ISS030-E-122639, via rawpy. [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) | `5922721d13f11795557d97fdeb0a60b900086c402bc82a848ff280d15b99ffd4` |
| [iss042e297200.NEF](https://github.com/letmaik/rawpy/blob/main/test/iss042e297200.NEF) | NASA, ISS042-E-297200, via rawpy | `b21e9752aaf8e678fe4d8138986bc9819aa89b7b969a28d43c619af3bd6d58c1` |
| [RAW_CANON_5DMARK2_PREPROD.CR2](https://github.com/letmaik/rawpy/blob/main/test/RAW_CANON_5DMARK2_PREPROD.CR2) | rawsamples.ch via rawpy. [Fixture notice](https://github.com/letmaik/rawpy/blob/main/test/README.txt) and [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | `0da28f6f2718ea82fdf95c35a1790597a3a7ecbe328a3f5b60a05f4e95e380e6` |
| [pug.heic](https://github.com/bigcat88/pillow_heif/blob/fbba42106392ff4c7aeda9cb577b55debc939eab/tests/images/heif_other/pug.heic) | [Alexander Piskun’s Pillow-Heif contribution](https://github.com/bigcat88/pillow_heif/commit/fbba42106392ff4c7aeda9cb577b55debc939eab), [Apache 2.0 at that revision](https://github.com/bigcat88/pillow_heif/blob/fbba42106392ff4c7aeda9cb577b55debc939eab/LICENSE) | `1ddce96766efbfa0f6bdf634bdab26bdeff831393df8d67f4cdc7b7a7afebc67` |

## RAW results

As-shot RGB16 pixels were SHA-256 identical on reopening **within each decoder**. All six as-shot runs contained information below 8-bit precision. The two decoders returned the same original EXIF orientation, capture wall clock, ISO, shutter, aperture and focal length within floating-point tolerance. Make and model names vary in spelling. All three originals were upright. Rotated and mirrored camera files still need field testing.

| Camera | Apple active pixels | LibRaw active pixels | ISO, exposure, aperture, focal length | Apple as-shot temperature / tint | Spatial correlation |
|---|---:|---:|---|---:|---:|
| Nikon D3S | 4256 × 2832 | 4284 × 2844 | 3200, 0.625 s, f/1.4, 28 mm | 5426 K / +68.7 | 0.99302 |
| Nikon D4 | 4928 × 3280 | 4940 × 3292 | 6400, 0.2 s, f/1.4, 28 mm | 7417 K / +16.9 | 0.99581 |
| Canon EOS 5D Mark II preproduction | 5616 × 3744 | 5634 × 3752 | 3200, 0.05 s, f/1.2, 50 mm | 6757 K / −5.3 | 0.99620 |

Spatial correlation is Pearson correlation of log-transformed mean linear luminance in a 24 × 24 grid covering each active image. This can catch gross orientation and crop problems. Differences in active area should be considered when comparing masks across decoders. The two developments still have different brightness and colour responses.

### Custom balance and highlight recovery

New LibRaw developments omit unspecified black and saturation overrides. In the 5D Mark II original, passing both keys with explicit `undefined` changed mean linear RGB to (0.312, 0.113, 0.203). Omitting both restored (0.016, 0.021, 0.068), consistent with the blue-lit image and automatic sensor levels. Apple's result was (0.013, 0.012, 0.060).

For custom white balance, the adapter maps a modelled white point through the camera's XYZ matrix and uses the reciprocal channel responses. It transitions between a [Planckian approximation](https://colour.readthedocs.io/en/latest/_modules/colour/temperature/kang2002.html) and [CIE daylight](https://colour.readthedocs.io/en/latest/_modules/colour/temperature/cie_d.html) across 4000–5000 K. Cameras without a usable RGB matrix keep the simple multiplier fallback. [LibRaw's data structures](https://www.libraw.org/docs/API-datastruct.html) describe the matrix and orientation flags. Saved LibRaw 1.6.0 projects retain their old white balance and sensor-level handling. Newly developed LibRaw files record the `-wb2` revision.

| Camera | Custom colour difference, legacy → current | Apple clipped channels, Clip → Recover | LibRaw clipped channels, Clip → Recover |
|---|---:|---:|---:|
| Nikon D3S | 10.51 → 3.66 pp | 1,193 → 1,188 | 897 → 32 |
| Nikon D4 | 8.02 → 5.88 pp | 185,068 → 184,958 | 271,658 → 83,429 |
| Canon EOS 5D Mark II | 15.86 → 3.82 pp | 733 → 747 | 97,860 → 743 |

For colour difference, divide each channel's full-image linear mean by the sum of the three means. Average the three absolute differences from Apple's corresponding shares and multiply by 100 for percentage points. The comparison at 4200 K and tint +5 includes the sensor-level fix. It measures agreement on these frames only. A calibrated chart under controlled light is still needed for accuracy testing.

Recover produced different RGB16 pixels from Clip on all three cameras in both decoders. Clipped counts sum individual channel samples equal to 65,535. The Canon Apple path recorded 14 additional clipped channels with Recover. A change in this count alone cannot establish improved highlight detail.

## Camera depth

The external iPhone 13 Pro test original was 4032 × 3024. Silvergrain extracted a 768 × 576 disparity plane twice with identical bytes. An independent AVFoundation decode applied the EXIF orientation, converted to float disparity, and normalized the same positive range. All 442,368 samples agreed exactly after 8-bit quantization. The near foreground is light and the distant wall dark.

On Mac, open an uncropped colour copy, choose **Masks → Depth mask → Choose camera original…** and select the matching HEIC or JPEG. Confirm the overlay lines up, click a distance, then apply. For a supported file that already has embedded depth, use **Read depth from photo**. The picker reads depth only. Matching proportions cannot prove two photographs depict the same scene.

The local Chromium UI check supplied the actual decoded packet through a test bridge. It verified refusal of swapped dimensions, reselecting the same HEIC, delivery of the original bytes, then applying the correct mask. The native decoder was exercised independently. A complete signed Mac picker-to-project run, rotated originals, true distance maps and additional phones remain unverified.
## Check a Mac display with a Silvergrain export

On an awake Mac with Metal, run these commands from the repository root. The test saves a new two-pixel Rec. 2020 PQ PNG in a temporary directory. The left pixel is diffuse white. The right pixel is one stop brighter.

```sh
proof_dir="$(mktemp -d)"
SG_PQ_PROBE_FILE="$proof_dir/proof.png" cargo test --locked --manifest-path src-tauri/Cargo.toml --lib encoded_profiles_and_highlight_headroom
swift scripts/check-hdr-display.swift "$proof_dir/proof.png"
```

Core Image decodes the exported file into extended linear sRGB. The probe presents both patches on a small floating Metal surface for about three seconds. It leaves brightness settings and the active application alone. Exit 1 indicates the input or decoded levels failed the check. Exit 2 means the presentation did not complete or macOS reported less than 2× headroom while the window was visible. Check the active screen, brightness, power conditions and window visibility before repeating.

On 16 December 2026 the built-in Retina display reported 5.25× peak headroom during visible frames. The decoded ratio was 2.000016. This measures the exported file and the operating system’s available display range. The editor canvas, an external monitor and absolute luminance need separate checks.
