use etch_core::{wgpu, DevelopSettings, Engine, PreparedEdit};
use serde_json::{json, Value};

#[test]
fn the_entire_catalog_renders_on_the_gpu() {
    let instance = wgpu::Instance::default();
    let mut engine = match pollster::block_on(Engine::new(&instance, None)) {
        Ok(engine) => engine,
        Err(error) => {
            eprintln!("skipping: {error}");
            return;
        }
    };
    let (width, height) = (48, 32);
    let pixels: Vec<_> = (0..width * height)
        .flat_map(|i| {
            let c = (i % width) * 255 / (width - 1);
            [
                c as u8,
                (255 - c) as u8,
                (i % 255) as u8,
                if i < width { 0 } else { 255 },
            ]
        })
        .collect();
    let photo = engine.upload(width, height, &pixels);
    let catalog: Value =
        serde_json::from_str(include_str!("../src/creative.generated.json")).unwrap();
    let effects = catalog["effects"].as_array().unwrap();
    for effect in effects {
        let id = effect[0].as_str().unwrap();
        if let Some(ramp) = effect[1]["glyphs"].as_str().filter(|ramp| !ramp.is_empty()) {
            let size = 40 * 56 * ramp.chars().count();
            let mask: Vec<u8> = (0..size).map(|i| if i % 7 > 1 { 255 } else { 0 }).collect();
            engine.set_creative_atlas(ramp.into(), &mask).unwrap();
        }
        let settings: DevelopSettings = serde_json::from_value(json!({
            "creativeEffects": [{ "effect": id, "angle": 23, "phase": 0.23, "size": 63 }]
        }))
        .unwrap();
        let image = engine
            .render_to_rgba8(&photo, &PreparedEdit::from(&settings))
            .unwrap_or_else(|error| panic!("{id}: {error}"));
        assert_eq!(image.len(), pixels.len(), "{id}");
        if matches!(
            id,
            "bloom"
                | "motion-blur"
                | "aberration"
                | "studio-frame"
                | "glow"
                | "retrolux"
                | "vintage"
                | "black-white"
                | "hdr-scape"
                | "drama"
                | "noir"
                | "grunge"
        ) {
            // Absent tuning in legacy files must have the same response as zero.
            let render = |engine: &mut Engine, tuning: [f32; 4]| {
                let adjusted: DevelopSettings = serde_json::from_value(json!({
                    "creativeEffects": [{ "effect": id, "angle": 23, "phase": 0.23, "size": 63,
                                          "tuning": tuning }]
                }))
                .unwrap();
                engine
                    .render_to_rgba8(&photo, &PreparedEdit::from(&adjusted))
                    .unwrap()
            };
            assert!(
                image == render(&mut engine, [0.0; 4]),
                "{id} changed at zero"
            );
            assert!(
                image != render(&mut engine, [0.76; 4]),
                "{id} ignored tuning"
            );
        }
        let (rgba, _) = image.as_chunks::<4>();
        assert!(
            rgba.iter().take(width as usize).all(|px| px[3] == 0),
            "{id} lost source transparency"
        );
        assert!(
            rgba.iter()
                .skip(width as usize)
                .any(|px| px[3] == 255 && px[..3] != [0, 0, 0]),
            "{id} blacked out the photo"
        );
    }
}

#[test]
fn photographic_effects_preserve_tones_geometry_and_streak_falloff() {
    let instance = wgpu::Instance::default();
    let mut engine = match pollster::block_on(Engine::new(&instance, None)) {
        Ok(engine) => engine,
        Err(error) => {
            eprintln!("skipping: {error}");
            return;
        }
    };
    engine
        .set_creative_atlas(" ".into(), &vec![0; 40 * 56])
        .unwrap();
    const W: usize = 256;
    const H: usize = 144;
    let mut render = |gray: fn(usize) -> u8, layer: Value| {
        let pixels: Vec<u8> = (0..W * H)
            .flat_map(|i| {
                let v = gray(i % W);
                [v, v, v, 255]
            })
            .collect();
        let photo = engine.upload(W as u32, H as u32, &pixels);
        let settings: DevelopSettings =
            serde_json::from_value(json!({"creativeEffects": [layer]})).unwrap();
        engine
            .render_to_rgba8(&photo, &PreparedEdit::from(&settings))
            .unwrap()
    };
    let at = |image: &[u8], x: usize, y: usize| image[(y * W + x) * 4];

    // Keep the neutral ramp inside the unvignetted center of the frame.
    // The shadow and highlight steps should remain distinguishable.
    for effect in ["black-white", "noir", "drama", "bloom", "hdr-scape"] {
        let frame = render(
            |x| (x.saturating_sub(64) * 2).min(255) as u8,
            json!({"effect": effect, "phase": 0.0}),
        );
        let tones = [16, 32, 220, 238].map(|x| at(&frame, 64 + x / 2, H / 2));
        assert!(
            tones[0] > 0 && tones[0] < tones[1],
            "{effect} shadows {tones:?}"
        );
        assert!(
            tones[2] < tones[3] && tones[3] < 255,
            "{effect} highlights {tones:?}"
        );
    }

    // Falloff concentrates energy at the center of a blurred white stripe.
    let mut streak = |detail| {
        render(
            |x| if (120..136).contains(&x) { 255 } else { 0 },
            json!({"effect":"motion-blur","size":120,"angle":0,"detail":detail}),
        )
    };
    let even = streak(0.0);
    let tapered = streak(1.0);
    assert!(at(&tapered, 128, H / 2) > at(&even, 128, H / 2) + 25);
    assert!(at(&tapered, 146, H / 2) < at(&even, 146, H / 2));

    // A wide mount must scale the photo uniformly and leave room for a caption.
    let mount = render(
        |_| 0,
        json!({"effect":"studio-frame","size":112,"detail":0.8}),
    );
    let w = (0..W).filter(|&x| at(&mount, x, H / 2) < 16).count();
    let h = (0..H).filter(|&y| at(&mount, W / 2, y) < 16).count();
    assert!(
        h > H / 3 && (w * H).abs_diff(h * W) <= 2 * W,
        "mount {w}x{h}"
    );

    // An odd-height crop at this spacing puts every 21st row exactly on
    // a 274 x 180 raster boundary. Tie-breaking must match y-up WebGL
    // despite the native engine storing the frame top-to-bottom.
    let (w, h) = (288, 189);
    let patch = engine.upload(
        2 * w,
        2 * h,
        &[128, 128, 128, 255].repeat((4 * w * h) as usize),
    );
    let settings: DevelopSettings = serde_json::from_value(json!({
        "crop": {"x":0.25,"y":0.25,"width":0.5,"height":0.5},
        "creativeEffects": [{
            "effect":"dither", "size":4, "angle":0, "dither":"bayer2", "detail":1
        }]
    }))
    .unwrap();
    let edit = PreparedEdit::from(&settings);
    assert_eq!(edit.output_size(2 * w, 2 * h), (w, h));
    let frame = engine.render_to_rgba8_sized(&patch, &edit, w, h).unwrap();
    assert_eq!(frame.len(), (4 * w * h) as usize);
    for y in 0..h {
        let v = (2 * (h - 1 - y) + 1) * 180 / (2 * h);
        for x in 0..w {
            let u = (2 * x + 1) * 274 / (2 * w);
            let expected = if u % 2 == v % 2 { 255 } else { 0 };
            assert_eq!(
                frame[((y * w + x) * 4) as usize],
                expected,
                "Bayer at {x},{y}"
            );
        }
    }
}
