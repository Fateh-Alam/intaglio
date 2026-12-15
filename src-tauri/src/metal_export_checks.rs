//! Opt-in optimized native export checks. See docs/METAL_EXPORT_CHECKS.md.
//! Test inputs must be generated separately, keeping their cost out of RSS.
use super::*;
use std::{
    cell::Cell,
    fs,
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

thread_local! {
    static CANCEL_JOB: Cell<Option<u32>> = const { Cell::new(None) };
    static CANCEL_TIME: Cell<Option<Instant>> = const { Cell::new(None) };
}

// Fire the actual cancellation command at a deterministic in-flight point,
// with at least one tile still pending. Compiled only by the test harness.
pub(super) fn cancel_after_tile(id: u32) {
    if CANCEL_JOB.get() == Some(id) {
        CANCEL_JOB.set(None);
        CANCEL_TIME.set(Some(Instant::now()));
        metal_cancel(id);
    }
}

fn renderer() -> Engine {
    let mut desc = wgpu::InstanceDescriptor::new_without_display_handle();
    desc.backends = wgpu::Backends::METAL;
    let instance = wgpu::Instance::new(desc);
    pollster::block_on(Engine::new(&instance, None)).unwrap()
}

struct Run {
    root: PathBuf,
    output: PathBuf,
    mp: u32,
    size: [u32; 2],
}

impl Run {
    fn new(mp: u32) -> Self {
        let root = PathBuf::from(
            std::env::var_os("SG_EXPORT_FIXTURES").expect("Generate the demo inputs first"),
        );
        let output = root.join(format!("export-{mp}-{}", std::process::id()));
        fs::create_dir(&output).unwrap();
        let size = match mp {
            24 => [6000, 4000],
            100 => [10000, 10000],
            _ => unreachable!(),
        };
        Self {
            root,
            output,
            mp,
            size,
        }
    }

    // Use the same render and unique-name writer as the native folder path.
    // Include an explicit sync before stopping each timer.
    fn export(
        &self,
        engine: &mut Engine,
        id: u32,
        source: char,
        layers: serde_json::Value,
    ) -> Result<(PathBuf, Duration), String> {
        let mut job = Job {
            settings: serde_json::from_value(serde_json::json!({
                "brightness": 0.35, "contrast": 0.12, "vibrance": 0.21,
                "filmEmulation": "kodak_portra_400", "filmEmulationStrength": 0.5,
                "creativeEffects": layers
            }))
            .unwrap(),
            cube: None,
            atlases: vec![],
            size: self.size,
            source_size: self.size,
            lengths: [0; 3],
            linear: false,
            quality: 95,
            format: "image/jpeg".into(),
            profile: "srgb".into(),
        };
        assert_eq!(
            PreparedEdit::from(&job.settings).creative.len(),
            layers.as_array().unwrap().len()
        );
        let input = self.root.join(format!("demo-{}-{source}.jpg", self.mp));
        let start = Instant::now();
        let bytes = fs::read(input).unwrap();
        job.lengths[0] = bytes.len();
        let result = render(engine, id, job, bytes);
        engine.release_export_images();
        let encoded = result?;
        let name = crate::export_files::save_unique(
            &self.output,
            "frame.jpg",
            &encoded,
            &["jpg", "png", "webp"],
        )?;
        let path = self.output.join(name);
        fs::OpenOptions::new()
            .write(true)
            .open(&path)
            .unwrap()
            .sync_all()
            .unwrap();
        Ok((path, start.elapsed()))
    }

    fn verify(&self, path: &Path, elapsed: Duration, label: &str) {
        let jpeg = fs::read(path).unwrap();
        assert!(jpeg.ends_with(&[0xff, 0xd9]));
        let decoded = image::load_from_memory_with_format(&jpeg, image::ImageFormat::Jpeg).unwrap();
        assert_eq!([decoded.width(), decoded.height()], self.size);
        eprintln!(
            "{}MP {label} {:.3} ms {} bytes",
            self.mp,
            elapsed.as_secs_f64() * 1e3,
            jpeg.len()
        );
    }

    fn clean(&self, files: &[PathBuf]) {
        for file in files {
            fs::remove_file(file).unwrap();
        }
        fs::remove_dir(&self.output).unwrap();
    }
}

/// Compare the real 2× custom export with the same edit rendered in a
/// single pass. This covers both the reported Firebird seam and the native
/// tile boundaries. Set SG_FIREBIRD_JPEG to retain a new file for inspection.
#[test]
#[ignore = "Requires Metal and a 20 MP working surface"]
fn firebird_2x_halation() {
    use std::io::Write;
    let source =
        fs::read(Path::new(env!("CARGO_MANIFEST_DIR")).join("../public/demo.jpg")).unwrap();
    let job = |format: &str| Job {
        settings: DevelopSettings {
            halation: 0.4,
            halation_threshold: 0.65,
            halation_radius: 1.55,
            ..Default::default()
        },
        cube: None,
        atlases: vec![],
        size: [4000, 5000],
        source_size: [2000, 2500],
        lengths: [source.len(), 0, 0],
        linear: false,
        quality: 90,
        format: format.into(),
        profile: "srgb".into(),
    };
    let mut engine = renderer();
    let jpeg = render(&mut engine, 94301, job("image/jpeg"), source.clone()).unwrap();
    engine.release_export_images();
    if let Some(path) = std::env::var_os("SG_FIREBIRD_JPEG") {
        fs::File::create_new(path)
            .unwrap()
            .write_all(&jpeg)
            .unwrap();
    }

    // The WebP handoff exposes the same finished sRGB bytes before compression.
    let tiled = render(&mut engine, 94302, job("image/webp"), source.clone()).unwrap();
    engine.release_export_images();
    let photo = crate::wide::decode(&source).unwrap().upload(&engine);
    let control = job("image/jpeg");
    let mut full = Vec::new();
    engine
        .export_tiles(
            &photo,
            &PreparedEdit::from(&control.settings),
            control.size,
            5000,
            false,
            || false,
            |rect, bytes, stride| {
                assert_eq!(rect, [0, 0, 4000, 5000]);
                assert_eq!(stride, 16000);
                full.extend_from_slice(bytes);
                Ok(())
            },
        )
        .unwrap();
    engine.release_export_images();
    drop(photo);

    fn compare(label: &str, a: &[u8], b: &[u8], channels: usize) {
        assert_eq!(a.len(), 4000 * 5000 * channels);
        assert_eq!(a.len(), b.len());
        let mut regions = [
            ("all", 0u64, 0u64, 0u8),
            ("reported and native seams", 0, 0, 0),
            ("x1816 y3632", 0, 0, 0),
        ];
        for (i, (p, q)) in a
            .chunks_exact(channels)
            .zip(b.chunks_exact(channels))
            .enumerate()
        {
            let (x, y) = (i % 4000, i / 4000);
            let near = |n: usize| [1816, 2048, 3632, 4096].iter().any(|&s| n.abs_diff(s) <= 4);
            let corner = x.abs_diff(1816) <= 32 && y.abs_diff(3632) <= 32;
            for (check, (_, n, sum, peak)) in [true, near(x) || near(y), corner]
                .into_iter()
                .zip(&mut regions)
            {
                if check {
                    *n += 3;
                    for c in 0..3 {
                        let d = p[c].abs_diff(q[c]);
                        *sum += u64::from(d);
                        *peak = (*peak).max(d);
                    }
                }
            }
        }
        for (region, n, sum, peak) in regions {
            let mean = sum as f64 / n as f64;
            eprintln!("{label} {region}: RGB peak={peak} mean={mean:.6} /255");
            assert!(mean < 0.03 && (channels == 3 || peak <= 3));
        }
    }
    compare("before encoding", &tiled, &full, 4);
    drop(tiled);

    let rgba = image::RgbaImage::from_raw(4000, 5000, full).unwrap();
    let mut reference = Vec::new();
    image::codecs::jpeg::JpegEncoder::new_with_quality(&mut reference, control.quality)
        .encode_image(&image::DynamicImage::ImageRgba8(rgba).into_rgb8())
        .unwrap();
    eprintln!("JPEG byte-identical: {}", jpeg == reference);
    let decode = |data: &[u8]| {
        let img = image::load_from_memory_with_format(data, image::ImageFormat::Jpeg).unwrap();
        assert_eq!([img.width(), img.height()], control.size);
        img.into_rgb8().into_raw()
    };
    compare("decoded JPEG", &decode(&jpeg), &decode(&reference), 3);
}

fn check_files(mp: u32) {
    let run = Run::new(mp);
    let mut engine = renderer();
    let plain = serde_json::json!([]);
    let (single, elapsed) = run.export(&mut engine, 91001, 'a', plain.clone()).unwrap();
    run.verify(&single, elapsed, "first");
    let original = fs::read(&single).unwrap();

    let request = Instant::now();
    // The cancelled job ID persists between tests, just as it does between
    // exports in the app. Never reuse it for a different batch.
    let cancel_id = 91002 + mp;
    CANCEL_JOB.set(Some(cancel_id));
    let error = run
        .export(&mut engine, cancel_id, 'b', plain.clone())
        .unwrap_err();
    let stopped = Instant::now();
    let cancelled = CANCEL_TIME.take().expect("did not receive a tile");
    assert!(error.contains("Export cancelled"), "{error}");
    assert_eq!(fs::read_dir(&run.output).unwrap().count(), 1);
    assert_eq!(fs::read(&single).unwrap(), original);
    eprintln!(
        "{mp}MP cancelled after first tile at {:.3} ms, returned in {:.3} ms, no partial file",
        (cancelled - request).as_secs_f64() * 1e3,
        (stopped - cancelled).as_secs_f64() * 1e3
    );

    // Both jobs must succeed immediately after cancellation, with the same
    // renderer and no destructive overwrite of the first file.
    let batch = Instant::now();
    let (a, time_a) = run.export(&mut engine, 91003, 'a', plain.clone()).unwrap();
    let (b, time_b) = run.export(&mut engine, 91004, 'b', plain).unwrap();
    eprintln!("{mp}MP batch {:.3} ms", batch.elapsed().as_secs_f64() * 1e3);
    assert_eq!(a, run.output.join("frame-2.jpg"));
    assert_eq!(b, run.output.join("frame-3.jpg"));
    run.verify(&a, time_a, "batch A");
    run.verify(&b, time_b, "batch B");
    assert_eq!(fs::read(&single).unwrap(), original);
    assert!(fs::read(&a).unwrap() == original);
    assert!(fs::read(&b).unwrap() != original);
    run.clean(&[single, a, b]);
}

#[test]
#[ignore = "Requires Metal, prepared demo JPEGs and a release binary"]
fn disk_24_mp() {
    check_files(24);
}

#[test]
#[ignore = "Requires Metal, prepared demo JPEGs and memory for a 100 MP export"]
fn disk_100_mp() {
    check_files(100);
}

#[test]
#[ignore = "Requires Metal and a prepared 24 MP JPEG"]
fn raster_24_mp() {
    let run = Run::new(24);
    let mut engine = renderer();
    let mut files = vec![];
    for (i, (name, layers)) in [
        ("plain", serde_json::json!([])),
        (
            "sort",
            serde_json::json!([{"effect":"pixel-sort","size":19,"detail":0.25}]),
        ),
        (
            "ordered",
            serde_json::json!([{"effect":"dither","dither":"bayer8"}]),
        ),
        (
            "diffusion",
            serde_json::json!([{"effect":"dither","dither":"floyd"}]),
        ),
    ]
    .into_iter()
    .enumerate()
    {
        let (path, time) = run
            .export(&mut engine, 91200 + i as u32, 'a', layers)
            .unwrap();
        run.verify(&path, time, name);
        for other in &files {
            assert!(
                fs::read(other).unwrap() != fs::read(&path).unwrap(),
                "unchanged {name}"
            );
        }
        files.push(path);
    }
    run.clean(&files);
}
