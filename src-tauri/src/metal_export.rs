//! One bounded, cancellable Metal job at a time, independent of the viewport.
//! No file paths cross this bridge. Existing Save and batch destinations
//! receive the encoded result only after the entire render succeeds.
use etch_core::{wgpu, CubeLut, DevelopSettings, Engine, PreparedEdit};
use serde::Deserialize;
use std::sync::{
    atomic::{AtomicU32, Ordering},
    Mutex,
};
use tauri::ipc::{InvokeBody, Request, Response};

const MAX_BYTES: usize = 960 * 1024 * 1024;
static INBOX: Mutex<(u32, Vec<u8>)> = Mutex::new((0, Vec::new()));
static CANCELLED: AtomicU32 = AtomicU32::new(0);
static WORKER: Mutex<Option<Engine>> = Mutex::new(None);

#[tauri::command]
pub fn metal_append(request: Request<'_>) -> Result<(), String> {
    let InvokeBody::Raw(raw) = request.body() else {
        return Err("Expected export data.".into());
    };
    let (head, body) = raw.split_at_checked(8).ok_or("Missing upload header.")?;
    let id = u32::from_le_bytes(head[..4].try_into().unwrap());
    let offset = u32::from_le_bytes(head[4..8].try_into().unwrap()) as usize;
    if id == 0 || body.is_empty() || body.len() > 8 * 1024 * 1024 || offset + body.len() > MAX_BYTES
    {
        return Err("Invalid export chunk.".into());
    }
    let mut slot = INBOX.lock().map_err(|_| "Upload unavailable.")?;
    if offset == 0 {
        *slot = (id, Vec::new());
    }
    if slot.0 != id || offset != slot.1.len() {
        return Err("Upload superseded.".into());
    }
    slot.1.extend_from_slice(body);
    Ok(())
}

#[tauri::command]
pub fn metal_cancel(id: u32) {
    CANCELLED.store(id, Ordering::Release);
    if let Ok(mut slot) = INBOX.lock() {
        if slot.0 == id {
            *slot = (0, Vec::new());
        }
    }
}

#[derive(Deserialize)]
struct Atlas {
    ramp: String,
    pixels: Vec<u8>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    settings: DevelopSettings,
    cube: Option<String>,
    atlases: Vec<Atlas>,
    size: [u32; 2],
    source_size: [u32; 2],
    lengths: [usize; 3],
    linear: bool,
    quality: u8,
    format: String,
    profile: String,
}

#[tauri::command]
pub async fn metal_finish(id: u32, job: Job) -> Result<Response, String> {
    let bytes = {
        let mut slot = INBOX.lock().map_err(|_| "Upload unavailable.")?;
        if slot.0 != id || id == 0 {
            return Err("Export source was replaced.".into());
        }
        std::mem::take(&mut *slot).1
    };
    tauri::async_runtime::spawn_blocking(move || {
        let mut worker = WORKER.lock().map_err(|_| "Export renderer unavailable.")?;
        if worker.is_none() {
            let mut desc = wgpu::InstanceDescriptor::new_without_display_handle();
            desc.backends = wgpu::Backends::METAL;
            let instance = wgpu::Instance::new(desc);
            *worker =
                Some(pollster::block_on(Engine::new(&instance, None)).map_err(|e| e.to_string())?);
        }
        let engine = worker.as_mut().unwrap();
        let result = render(engine, id, job, bytes);
        engine.release_export_images();
        result.map(Response::new)
    })
    .await
    .map_err(|e| e.to_string())?
}

fn render(engine: &mut Engine, id: u32, job: Job, bytes: Vec<u8>) -> Result<Vec<u8>, String> {
    let cancelled = || CANCELLED.load(Ordering::Acquire) == id;
    if cancelled() {
        return Err("Export cancelled.".into());
    }
    let [width, height] = job.size;
    let [sw, sh] = job.source_size;
    let wide = match job.profile.as_str() {
        "srgb" => false,
        "p3" | "pq" if job.format == "image/png" => true,
        _ => return Err("Invalid profile or format.".into()),
    };
    let valid = |w: u32, h: u32| {
        w > 0 && h > 0 && w <= 65535 && h <= 65535 && u64::from(w) * u64::from(h) <= 150_000_000
    };
    if !valid(width, height) || !valid(sw, sh) {
        return Err("Invalid photo dimensions.".into());
    }
    let [a, b, c] = job.lengths;
    let (source, rest) = bytes.split_at_checked(a).ok_or("Source truncated.")?;
    let (other, overlay) = rest.split_at_checked(b).ok_or("Exposure truncated.")?;
    if c != overlay.len() {
        return Err("Overlay truncated.".into());
    }
    let photo = if job.linear {
        if a != sw as usize * sh as usize * 6 {
            return Err("Invalid RGB16 buffer.".into());
        }
        let rgb = source
            .chunks_exact(2)
            .map(|p| u16::from_le_bytes([p[0], p[1]]))
            .collect();
        engine.upload_linear(sw, sh, rgb)
    } else {
        let img = crate::wide::decode(source)?;
        if img.dimensions() != (sw, sh) {
            return Err("Source orientation differs.".into());
        }
        img.upload(engine)
    };
    if !other.is_empty() {
        let (header, pixels) = other.split_at_checked(8).ok_or("Invalid exposure.")?;
        let w = u32::from_le_bytes(header[..4].try_into().unwrap());
        let h = u32::from_le_bytes(header[4..8].try_into().unwrap());
        engine
            .set_exposure(w, h, pixels)
            .map_err(|e| e.to_string())?;
    } else {
        engine.set_exposure(0, 0, &[]).map_err(|e| e.to_string())?;
    }
    let overlays = if c > 0 {
        let img = image::load_from_memory_with_format(overlay, image::ImageFormat::Png)
            .map_err(|e| e.to_string())?
            .into_rgba8();
        if img.dimensions() != (width, height) {
            return Err("Overlay size mismatch.".into());
        }
        Some(img)
    } else {
        None
    };
    drop(bytes);
    let cube = job
        .cube
        .as_ref()
        .map(|s| CubeLut::parse(s).ok_or("Invalid cube."))
        .transpose()?;
    engine.set_lut(cube.as_ref());
    engine.retain_creative_atlases(&[]);
    for atlas in job.atlases {
        engine
            .set_creative_atlas(atlas.ramp, &atlas.pixels)
            .map_err(|e| e.to_string())?;
    }
    let edit = PreparedEdit::from(&job.settings);
    let bpp = if wide { 8 } else { 4 };
    let mut output = vec![0u8; width as usize * height as usize * bpp];
    engine
        .export_tiles(
            &photo,
            &edit,
            job.size,
            2048,
            wide,
            cancelled,
            |[x, y, w, h], bytes, stride| {
                for j in 0..h as usize {
                    let start = ((y as usize + j) * width as usize + x as usize) * bpp;
                    let n = w as usize * bpp;
                    output[start..start + n].copy_from_slice(&bytes[j * stride..j * stride + n]);
                }
                #[cfg(test)]
                checks::cancel_after_tile(id);
                Ok(())
            },
        )
        .map_err(|e| e.to_string())?;
    drop(photo);
    if cancelled() {
        return Err("Export cancelled.".into());
    }
    if wide {
        finish_wide(
            &mut output,
            overlays.as_ref(),
            job.profile == "pq",
            cancelled,
        )?;
    } else if let Some(layer) = overlays {
        let mut base = image::RgbaImage::from_raw(width, height, output).ok_or("Invalid frame.")?;
        image::imageops::overlay(&mut base, &layer, 0, 0);
        output = base.into_raw();
    }
    let mut encoded = Vec::new();
    match job.format.as_str() {
        "image/jpeg" => {
            let rgb = image::RgbaImage::from_raw(width, height, output).ok_or("Invalid output.")?;
            image::codecs::jpeg::JpegEncoder::new_with_quality(&mut encoded, job.quality.max(1))
                .encode_image(&image::DynamicImage::ImageRgba8(rgb).into_rgb8())
                .map_err(|e| e.to_string())?;
        }
        "image/png" => {
            let mut info = png::Info::with_size(width, height);
            info.color_type = png::ColorType::Rgba;
            if wide {
                info.bit_depth = png::BitDepth::Sixteen;
            }
            if job.profile == "p3" {
                info.icc_profile = Some(
                    moxcms::ColorProfile::new_display_p3()
                        .encode()
                        .map_err(|e| e.to_string())?
                        .into(),
                );
            }
            let mut encoder =
                png::Encoder::with_info(&mut encoded, info).map_err(|e| e.to_string())?;
            if !wide {
                encoder.set_source_srgb(png::SrgbRenderingIntent::RelativeColorimetric);
            }
            encoder.set_compression(png::Compression::Fast);
            let mut writer = encoder.write_header().map_err(|e| e.to_string())?;
            if job.profile == "pq" {
                writer
                    .write_chunk(png::chunk::cICP, &[9, 16, 0, 1])
                    .map_err(|e| e.to_string())?;
            }
            writer
                .write_image_data(&output)
                .map_err(|e| e.to_string())?;
            writer.finish().map_err(|e| e.to_string())?;
        }
        "image/webp" => encoded = output, // the shared lossy WebP codec receives finished pixels
        _ => return Err("Unsupported format.".into()),
    }
    if cancelled() {
        return Err("Export cancelled.".into());
    }
    Ok(encoded)
}

// The title canvas and the SDR exporter composite straight alpha in encoded
// sRGB. Preserve both signed wide-gamut components and HDR headroom until
// the profile transform. Linear-light mixing would brighten translucent ink.
fn blend_overlay(rgb: &mut [f32; 4], ink: &[u8]) {
    use etch_core::reference::{linear_to_srgb, srgb_to_linear};
    let alpha = f32::from(ink[3]) / 255.0;
    if alpha == 0.0 {
        return;
    }
    let back = rgb[3] * (1.0 - alpha);
    rgb[3] = alpha + back;
    for k in 0..3 {
        let base = linear_to_srgb(rgb[k].abs()).copysign(rgb[k]);
        let mixed = (f32::from(ink[k]) / 255.0 * alpha + base * back) / rgb[3];
        rgb[k] = srgb_to_linear(mixed.abs()).copysign(mixed);
    }
}

// Extended linear sRGB -> Display P3 (D65) or BT.2020 PQ, 203 nit diffuse white.
fn finish_wide(
    frame: &mut [u8],
    overlay: Option<&image::RgbaImage>,
    pq: bool,
    cancelled: impl Fn() -> bool,
) -> Result<(), String> {
    let matrix = if pq {
        [
            [0.627404, 0.329283, 0.043313],
            [0.069097, 0.919540, 0.011363],
            [0.016391, 0.088013, 0.895596],
        ]
    } else {
        [
            [0.822462, 0.177538, 0.0],
            [0.033194, 0.966806, 0.0],
            [0.017083, 0.072397, 0.910520],
        ]
    };
    let transfer = |v: f32| {
        let x = v.max(0.0);
        if pq {
            let y = (x * 0.0203).min(1.0).powf(2610.0 / 16384.0);
            ((3424.0 / 4096.0 + 2413.0 / 128.0 * y) / (1.0 + 2392.0 / 128.0 * y))
                .powf(2523.0 / 32.0)
        } else if x <= 0.0031308 {
            x * 12.92
        } else {
            1.055 * x.powf(1.0 / 2.4) - 0.055
        }
    };
    for (i, px) in frame.chunks_exact_mut(8).enumerate() {
        if i % 65536 == 0 && cancelled() {
            return Err("Export cancelled.".into());
        }
        let mut rgb: [f32; 4] =
            std::array::from_fn(|k| half::f16::from_le_bytes([px[k * 2], px[k * 2 + 1]]).to_f32());
        if let Some(o) = overlay {
            let p = &o.as_raw()[4 * i..4 * i + 4];
            blend_overlay(&mut rgb, p);
        }
        for k in 0..4 {
            let code = if k == 3 {
                rgb[3]
            } else {
                let [r, g, b] = matrix[k];
                transfer(r * rgb[0] + g * rgb[1] + b * rgb[2])
            };
            px[2 * k..2 * k + 2]
                .copy_from_slice(&((code.clamp(0.0, 1.0) * 65535.0).round() as u16).to_be_bytes());
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "metal_export_checks.rs"]
mod checks;

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Cursor;

    fn job(format: &str, profile: &str, overlay: usize) -> Job {
        Job {
            settings: serde_json::from_str(r#"{"brightness":1.0}"#).unwrap(),
            cube: None,
            atlases: vec![],
            size: [2, 1],
            source_size: [2, 1],
            lengths: [12, 0, overlay],
            linear: true,
            quality: 95,
            format: format.into(),
            profile: profile.into(),
        }
    }

    #[test]
    #[ignore = "24 MP local export, includes encoding and synchronous file writes"]
    fn complete_exports() {
        use std::io::Write;
        use std::time::Instant;
        let mut engine = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)).unwrap();
        let demo = image::load_from_memory(include_bytes!("../../public/demo.jpg")).unwrap();
        let (width, height) = (6000, 4000);
        let mut jpeg = Vec::new();
        image::codecs::jpeg::JpegEncoder::new_with_quality(&mut jpeg, 95)
            .encode_image(
                &demo
                    .resize_exact(width, height, image::imageops::FilterType::Triangle)
                    .into_rgb8(),
            )
            .unwrap();
        let root = std::env::temp_dir().join(format!("silvergrain-export-{}", std::process::id()));
        std::fs::create_dir(&root).unwrap();
        let input = root.join("original.jpg");
        std::fs::write(&input, &jpeg).unwrap();
        // The source is ready on disk. Include decode, proxy, GPU passes,
        // readback, colour conversion, encoding and the complete file write.
        for (i, (format, profile)) in [
            ("image/jpeg", "srgb"),
            ("image/jpeg", "srgb"),
            ("image/jpeg", "srgb"),
            ("image/png", "p3"),
            ("image/png", "pq"),
        ]
        .iter()
        .copied()
        .enumerate()
        {
            let output = root.join(format!("copy-{i}"));
            let mut test = job(format, profile, 0);
            test.source_size = [width, height];
            test.size = test.source_size;
            test.linear = false;
            test.settings=serde_json::from_str(r#"{"brightness":0.35,"contrast":0.12,"vibrance":0.21,"filmEmulation":"kodak_portra_400","filmEmulationStrength":0.5}"#).unwrap();
            test.lengths = [jpeg.len(), 0, 0];
            let start = Instant::now();
            let bytes = render(
                &mut engine,
                1234 + i as u32,
                test,
                std::fs::read(&input).unwrap(),
            )
            .unwrap();
            let mut file = std::fs::File::create_new(&output).unwrap();
            file.write_all(&bytes).unwrap();
            file.sync_all().unwrap();
            drop(file);
            let elapsed = start.elapsed();
            assert_eq!(
                image::image_dimensions(&output)
                    .or_else(|_| image::ImageReader::open(&output)
                        .unwrap()
                        .with_guessed_format()
                        .unwrap()
                        .into_dimensions())
                    .unwrap(),
                (width, height)
            );
            eprintln!(
                "24 MP #{i} {format} {profile} {elapsed:?} {} bytes",
                bytes.len()
            );
            std::fs::remove_file(&output).unwrap();
            engine.release_export_images();
        }
        std::fs::remove_file(input).unwrap();
        std::fs::remove_dir(root).unwrap();
    }

    #[test]
    fn display_p3_primaries_survive_metal_round_trip() {
        let mut input = Vec::new();
        let mut info = png::Info::with_size(2, 1);
        info.color_type = png::ColorType::Rgb;
        info.icc_profile = Some(moxcms::ColorProfile::new_display_p3().encode().unwrap().into());
        {
            let encoder = png::Encoder::with_info(&mut input, info).unwrap();
            let mut writer = encoder.write_header().unwrap();
            writer.write_image_data(&[255, 0, 0, 0, 255, 0]).unwrap();
        }
        let crate::wide::Frame::Extended(2, 1, pixels) = crate::wide::decode(&input).unwrap() else {
            panic!("P3 input lost its extended range");
        };
        // P3 red falls outside the sRGB triangle in both directions.
        assert!(half::f16::from_bits(pixels[0]).to_f32() > 1.2);
        assert!(half::f16::from_bits(pixels[1]).to_f32() < -0.03);
        let mut engine = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)).unwrap();
        let mut test = job("image/png", "p3", 0);
        test.settings = serde_json::from_str("{}").unwrap();
        test.linear = false;
        test.lengths = [input.len(), 0, 0];
        let result = render(&mut engine, 21, test, input).unwrap();
        let image = image::load_from_memory(&result).unwrap().into_rgba16();
        for (x, expected) in [[65535, 0, 0], [0, 65535, 0]].iter().enumerate() {
            let actual = image.get_pixel(x as u32, 0);
            for k in 0..3 {
                assert!(actual[k].abs_diff(expected[k]) < 256, "pixel {x} {actual:?}");
            }
        }
    }

    #[test]
    fn overlay_preserves_coverage_and_extended_channels() {
        let mut base = [-0.04, 0.4, 2.0, 0.5];
        let original = base;
        blend_overlay(&mut base, &[255, 128, 7, 0]);
        assert_eq!(base, original);
        blend_overlay(&mut base, &[0, 0, 255, 64]);
        assert!(base[0] < 0.0 && base[2] > 1.0);
        assert!((base[3] - (0.5 + 32.0 / 255.0)).abs() < 1.0e-6);
        let mut transparent = [0.3, 0.4, 0.5, 0.0];
        blend_overlay(&mut transparent, &[255, 0, 0, 96]);
        assert_eq!(transparent, [1.0, 0.0, 0.0, 96.0 / 255.0]);
    }

    #[test]
    fn translucent_titles_match_sdr_after_p3_and_pq_decode() {
        let mut engine = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)).unwrap();
        // Half-opacity white over black and a black scrim over diffuse white.
        let mut layer = image::RgbaImage::new(2, 1);
        layer.put_pixel(0, 0, image::Rgba([255, 255, 255, 128]));
        layer.put_pixel(1, 0, image::Rgba([0, 0, 0, 128]));
        let mut bytes = Cursor::new(vec![0u8; 12]);
        bytes.get_mut()[6..].fill(255);
        bytes.set_position(12);
        layer.write_to(&mut bytes, image::ImageFormat::Png).unwrap();
        let bytes = bytes.into_inner();
        for profile in ["srgb", "p3", "pq"] {
            let mut test = job("image/png", profile, bytes.len() - 12);
            test.settings = DevelopSettings::default();
            let result = render(&mut engine, 22, test, bytes.clone()).unwrap();
            let pixels = crate::wide::decode(&result).unwrap();
            for (x, expected) in [128.0_f32, 127.0].into_iter().enumerate() {
                for k in 0..3 {
                    let code = match &pixels {
                        crate::wide::Frame::Standard(frame) => f32::from(frame.get_pixel(x as u32, 0)[k]),
                        crate::wide::Frame::Extended(_, _, values) => {
                            let v = half::f16::from_bits(values[x * 4 + k]).to_f32();
                            etch_core::reference::linear_to_srgb(v) * 255.0
                        }
                    };
                    assert!((code - expected).abs() <= 1.1, "{profile} pixel {x} channel {k} = {code}");
                }
            }
        }
    }

    #[test]
    fn encoded_profiles_and_highlight_headroom() {
        let mut engine = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)).unwrap();
        // After +1 EV the left pixel is diffuse white and the right is one stop above it.
        let rgb: Vec<u8> = [32768_u16, 32768, 32768, 65535, 65535, 65535]
            .into_iter()
            .flat_map(u16::to_le_bytes)
            .collect();
        let pq = render(&mut engine, 17, job("image/png", "pq", 0), rgb.clone()).unwrap();
        assert!(pq.windows(8).any(|w| w == b"cICP\x09\x10\x00\x01"));
        // Optional, non-overwriting handoff to scripts/check-hdr-display.swift.
        if let Some(path) = std::env::var_os("SG_PQ_PROBE_FILE") {
            use std::io::Write;
            std::fs::File::create_new(path).unwrap().write_all(&pq).unwrap();
        }
        let wide = crate::wide::decode(&pq).unwrap();
        let crate::wide::Frame::Extended(2, 1, ref hdr) = wide else {
            panic!("PQ should remain extended")
        };
        assert!((half::f16::from_bits(hdr[4]).to_f32() - 2.).abs() < 0.02);
        let decoded = image::load_from_memory(&pq).unwrap();
        assert_eq!(decoded.color(), image::ColorType::Rgba16);
        let values = decoded.into_rgba16();
        let white = values.get_pixel(0, 0)[0];
        let highlight = values.get_pixel(1, 0)[0];
        assert!(
            white.abs_diff(38075) < 70 && highlight > white + 4000,
            "PQ white {white}, highlight {highlight}"
        );
        assert_eq!(values.get_pixel(1, 0)[3], 65535);

        let mut layer = image::RgbaImage::new(2, 1);
        layer.put_pixel(1, 0, image::Rgba([255, 0, 0, 255]));
        let mut input = Cursor::new(rgb);
        input.set_position(12);
        layer.write_to(&mut input, image::ImageFormat::Png).unwrap();
        let bytes = input.into_inner();
        let n = bytes.len() - 12;
        let p3 = render(&mut engine, 18, job("image/png", "p3", n), bytes.clone()).unwrap();
        let reader = png::Decoder::new(Cursor::new(&p3)).read_info().unwrap();
        let icc = reader.info().icc_profile.as_ref().unwrap();
        let reference = moxcms::ColorProfile::new_display_p3().encode().unwrap();
        // Skip the header's variable creation date.
        assert_eq!(&icc[128..], &reference[128..]);
        assert_eq!(reader.info().bit_depth, png::BitDepth::Sixteen);
        let wide = crate::wide::decode(&p3).unwrap();
        let crate::wide::Frame::Extended(2, 1, ref p) = wide else {
            panic!("P3 should remain extended")
        };
        assert!((half::f16::from_bits(p[4]).to_f32() - 1.).abs() < 0.005);
        let converted = image::load_from_memory(&p3).unwrap().into_rgba16();
        let red = converted.get_pixel(1, 0);
        assert!(
            red[0] > 59000 && red[0] < 61000 && red[1] > 12500 && red[1] < 14000 && red[3] == 65535,
            "{red:?}"
        );
        let standard = render(&mut engine, 19, job("image/png", "srgb", n), bytes.clone()).unwrap();
        let image = image::load_from_memory(&standard).unwrap().into_rgba8();
        assert_eq!(image.get_pixel(1, 0).0, [255, 0, 0, 255]);
        let jpeg = render(&mut engine, 20, job("image/jpeg", "srgb", n), bytes).unwrap();
        assert_eq!(
            image::load_from_memory(&jpeg)
                .unwrap()
                .into_rgb8()
                .dimensions(),
            (2, 1)
        );
    }
}
