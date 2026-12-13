use etch_core::{wgpu, DevelopSettings, Engine, PreparedEdit};
use serde_json::json;
fn engine() -> Engine {
    pollster::block_on(Engine::new(&wgpu::Instance::default(), None)).unwrap()
}
fn prepare(v: serde_json::Value) -> PreparedEdit {
    PreparedEdit::from(&serde_json::from_value::<DevelopSettings>(v).unwrap())
}
#[test]
fn scope_counts_skip_alpha_and_keep_isolated_clips() {
    let mut engine = engine();
    let mut pixels = [92, 80, 75, 255].repeat(2051 * 8);
    pixels[..16].copy_from_slice(&[
        255, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 255, 255, 255, 255, 0,
    ]);
    let photo = engine.upload_owned(2051, 8, pixels);
    let bins = engine.scopes(&photo, &prepare(json!({})), true).unwrap();
    let values: Vec<_> = bins
        .chunks_exact(4)
        .map(|v| u32::from_le_bytes(v.try_into().unwrap()))
        .collect();
    assert_eq!(&values[148480..], &[2051 * 8 - 1, 2, 1, 1]);
    for plane in values[..131072].chunks_exact(32768) {
        assert_eq!(plane.iter().sum::<u32>(), 2051 * 8 - 1);
    }
}
#[test]
fn tiled_crop_is_equal_to_full_frame_and_stops_on_cancel() {
    let mut e = engine();
    let bytes = (0..400 * 240)
        .flat_map(|i| [(i % 213) as u8, (i / 400) as u8, 45, 255])
        .collect();
    let source = e.upload_owned(400, 240, bytes);
    let edit = prepare(
        json!({"crop":{"x":0.1,"width":0.8},"noiseReduction":0.48,"grain":0.12,
        "adjustmentLayers":[{"id":"mask","maskIds":["rad"],"params":{"structure":0.3,"sharpness":0.4}}],
        "masks":[{"id":"rad","type":"radial","blendMode":"ADD","params":{"center":{"x":0.5,"y":0.5},"radius":0.42}}]}),
    );
    let control = e.render_to_rgba8_sized(&source, &edit, 320, 240).unwrap();
    let mut tiled = vec![0; control.len()];
    e.export_tiles(
        &source,
        &edit,
        [320, 240],
        96,
        false,
        || false,
        |[x, y, w, h], data, stride| {
            for j in 0..h as usize {
                let start = ((y as usize + j) * 320 + x as usize) * 4;
                let n = w as usize * 4;
                tiled[start..start + n].copy_from_slice(&data[j * stride..j * stride + n]);
            }
            Ok(())
        },
    )
    .unwrap();
    let max = control
        .iter()
        .zip(tiled)
        .map(|(a, b)| a.abs_diff(b))
        .max()
        .unwrap();
    assert!(max <= 2, "tile deviation {max}");
    assert!(e
        .export_tiles(
            &source,
            &edit,
            [320, 240],
            96,
            false,
            || true,
            |_, _, _| panic!()
        )
        .is_err());
}

#[test]
fn tiled_glow_stays_on_the_document_grid_across_resized_outputs() {
    let mut e = engine();
    // A bright, narrow repeating detail against a dark field exposes even
    // fractional shifts in the samples driving halation and bloom.
    let (width, height) = (401, 277);
    let pixels = (0..width * height)
        .flat_map(|i| {
            let (x, y) = (i % width, i / width);
            if (x + 3 * y) % 31 < 5 || (3 * x + y) % 47 < 4 {
                [249, 223, 186, 255]
            } else {
                [27, 34, 48, 255]
            }
        })
        .collect();
    let source = e.upload_owned(width, height, pixels);
    let edit = prepare(json!({
        "halation":0.86, "halationThreshold":0.72, "halationRadius":0.64,
        "bloom":0.58, "bloomThreshold":0.61, "bloomRadius":0.67
    }));
    for [w, h] in [[802, 554], [653, 451], [393, 272]] {
        let mut render = |edge| {
            let mut pixels = vec![0; (w * h * 4) as usize];
            e.export_tiles(
                &source, &edit, [w, h], edge, false, || false,
                |[left, top, tw, th], data, stride| {
                    for row in 0..th as usize {
                        let offset = ((top as usize + row) * w as usize + left as usize) * 4;
                        let count = tw as usize * 4;
                        pixels[offset..offset + count]
                            .copy_from_slice(&data[row * stride..row * stride + count]);
                    }
                    Ok(())
                },
            ).unwrap();
            pixels
        };
        let full = render(1024);
        let tiled = render(176);
        let mut max = 0;
        let mut total = 0u64;
        for (a, b) in full.iter().zip(&tiled) {
            let delta = a.abs_diff(*b);
            max = max.max(delta);
            total += u64::from(delta);
        }
        let mean = total as f64 / (w * h * 3) as f64;
        eprintln!("{w}x{h} tiled glow max {max}, mean {mean:.5}");
        assert!(max <= 3 && mean < 0.1, "{w}x{h} tiled glow shifted");
    }
}

#[test]
fn double_exposure_is_aligned_and_limited_to_depth() {
    let mut e = engine();
    let source = e.upload_owned(32, 16, [30, 80, 150, 255].repeat(512));
    e.set_exposure(32, 16, &[220, 90, 5, 255].repeat(512))
        .unwrap();
    let edit = prepare(json!({
        "secondExposure":{"x":0,"y":0,"scale":1,"angle":0,"opacity":1,"blend":"normal","maskPlateId":"a","luminance":null,"feather":0.3},
        "adjustmentLayers":[{"id":"a","maskIds":["m"],"params":{}}],
        "masks":[{"id":"m","type":"brush","blendMode":"ADD","params":{"selection":{"kind":"depth","width":2,"height":1,"data":"AP8=","angle":0,"low":0.5,"high":1,"falloff":0.01,"invert":false},"strokes":[]}}]
    }));
    let image = e.render_to_rgba8(&source, &edit).unwrap();
    assert!(image[0] < 40 && image[31 * 4] > 210);
}

#[test]
#[ignore = "requires a GPU and full-resolution allocations"]
fn large_24_mp() {
    check_detail(6000, 4000);
}

#[test]
#[ignore = "requires a GPU and full-resolution allocations"]
fn large_100_mp() {
    check_detail(10000, 10000);
}

fn check_detail(width: u32, height: u32) {
    let mut e = engine();
    let edit = prepare(json!({}));
    // Warm the shaders before measuring the two input sizes independently.
    let tiny = e.upload(4, 4, &[88; 64]);
    e.export_tiles(
        &tiny,
        &edit,
        [4, 4],
        2048,
        false,
        || false,
        |_, _, _| Ok(()),
    )
    .unwrap();
    let count = width as usize * height as usize;
    let pixels = [24, 80, 110, 255, 230, 75, 98, 255].repeat(count / 2);
    let start = std::time::Instant::now();
    let photo = e.upload_owned(width, height, pixels);
    let uploaded = start.elapsed();
    let mut rendered = 0;
    e.export_tiles(
        &photo,
        &edit,
        [width, height],
        2048,
        false,
        || false,
        |[x, y, w, h], data, stride| {
            for j in 0..h as usize {
                let row = &data[j * stride..j * stride + w as usize * 4];
                assert!(
                    row[0] < 40 && row[4] > 210 && row[row.len() - 4] > 210,
                    "Lost source detail on tile {x},{y} row {j}: {:?}",
                    &row[..8]
                );
            }
            rendered += w as usize * h as usize;
            Ok(())
        },
    )
    .unwrap();
    assert_eq!(rendered, count);
    eprintln!(
        "{width}x{height} upload or proxy {:?}, Metal render and readback {:?}",
        uploaded,
        start.elapsed() - uploaded
    );
    e.release_export_images();
}

#[test]
fn pq_scope_counts_actual_linear_highlights() {
    let mut e = engine();
    let photo = e.upload_linear(
        4,
        1,
        vec![
            0, 0, 0, 10000, 10000, 10000, 32768, 32768, 32768, 65535, 65535, 65535,
        ],
    );
    let bytes = e
        .signal_scopes(&photo, &prepare(json!({"brightness":3.0})), true, true)
        .unwrap();
    let values: Vec<_> = bytes
        .chunks_exact(4)
        .map(|p| u32::from_le_bytes(p.try_into().unwrap()))
        .collect();
    assert_eq!(&values[148480..], &[4, 3, 1, 0]);
}
