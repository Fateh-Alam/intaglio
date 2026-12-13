//! Shape checks for the common linear-light develop reference.
use etch_core::{
    reference::{develop_base, srgb_to_linear},
    DevelopParams, DevelopSettings,
};

fn white(temperature: f32) -> [f32; 3] {
    let settings = DevelopSettings {
        temperature,
        ..Default::default()
    };
    develop_base([1.0; 3], &DevelopParams::from(&settings))
}

#[test]
fn temperature_preserves_neutral_and_existing_grades_outside_the_join() {
    for (amount, expected) in [
        (-4.0, [0.685260, 1.016767, 1.760693]),
        (-0.4, [0.959421, 1.007627, 1.043935]),
        (0.0, [1.0; 3]),
        (0.3, [1.015353, 1.003079, 0.924289]),
        (2.4, [1.173770, 0.976720, 0.718925]),
    ] {
        for (actual, target) in white(amount).into_iter().zip(expected) {
            assert!((actual - target).abs() < 0.000003, "temperature {amount}");
        }
    }
}

#[test]
fn temperature_warms_monotonically_without_a_jump_at_6600_kelvin() {
    let mut previous = white(-0.2);
    for step in -199..=400 {
        let current = white(step as f32 / 1000.0);
        let [r, g, b] = current;
        assert!(r > previous[0] && b < previous[2], "reversal at {step}");
        assert!((0.2126 * r + 0.7152 * g + 0.0722 * b - 1.0).abs() < 0.000002);
        for (new, old) in current.into_iter().zip(previous) {
            assert!((new - old).abs() < 0.0004, "jump at {step}");
        }
        previous = current;
    }
}

#[test]
fn tone_endpoints_preserve_neutral_ramp_order() {
    for amount in [-1.0, 1.0] {
        for params in [
            DevelopParams {
                highlights: amount,
                ..Default::default()
            },
            DevelopParams {
                whites: amount,
                ..Default::default()
            },
            DevelopParams {
                blacks: amount,
                ..Default::default()
            },
            DevelopParams {
                shadows: amount,
                ..Default::default()
            },
        ] {
            let mut last = -1.0;
            for step in 0..=4095 {
                let x = srgb_to_linear(step as f32 / 4095.0);
                let value = develop_base([x; 3], &params)[0];
                assert!(value.is_finite() && value >= last, "reversal at {step}");
                last = value;
            }
        }
    }
}

#[test]
fn contrast_and_dehaze_anchor_black_and_white_without_reversing_the_ramp() {
    for (contrast, dehaze) in [(1.0, 0.0), (-1.0, 0.0), (0.0, 1.0), (1.0, 1.0)] {
        let p = DevelopParams {
            contrast,
            dehaze,
            temperature: 6500.0,
            ..Default::default()
        };
        let mut last = -1.0;
        for step in 0..=4096 {
            let y = step as f32 / 4096.0;
            let out = develop_base([y; 3], &p)[0];
            assert!(
                out > last && out <= 1.0,
                "{contrast} {dehaze} at {y}: {out}"
            );
            last = out;
        }
        for value in [0.0, 1.0, 2.0] {
            assert_eq!(develop_base([value; 3], &p), [value; 3]);
        }
        let [r, g, b] = develop_base([0.08, 0.16, 0.64], &p);
        assert!((2.0 * r - g).abs() < 1e-6 && (8.0 * r - b).abs() < 1e-6);
    }
}

#[test]
fn exposure_remains_linear_and_protection_catches_single_channel_clipping() {
    let p = DevelopParams {
        exposure: 1.0,
        temperature: 6500.0,
        ..Default::default()
    };
    let blue = [0.04, 0.08, 0.64];
    assert_eq!(develop_base(blue, &p), [0.08, 0.16, 1.28]);
    let guarded = DevelopParams {
        protect_highlights: 1.0,
        ..p
    };
    let [r, g, b] = develop_base(blue, &guarded);
    assert!(b > blue[2] && b < 1.0);
    assert!((2.0 * r - g).abs() < 1e-6 && (16.0 * r - b).abs() < 1e-6);
    assert_eq!(develop_base([0.10; 3], &guarded), [0.20; 3]);
    assert_eq!(develop_base([1.5; 3], &guarded), [1.5; 3]);
}

#[test]
fn chroma_boosts_keep_colour_detail_across_sdr_and_extended_values() {
    let p = DevelopParams {
        saturation: 1.0,
        vibrance: 0.8,
        ..Default::default()
    };
    for c in [[0.14, 0.19, 0.86], [0.87, 0.06, 0.015], [0.13, 0.76, 0.23]] {
        let out = develop_base(c, &p);
        assert!(out.iter().all(|x| *x > 0.0 && *x < 1.0), "{c:?} -> {out:?}");
        let spread = |v: [f32; 3]| v[0].max(v[1]).max(v[2]) - v[0].min(v[1]).min(v[2]);
        assert!(spread(out) > spread(c));
    }
    for [r, g, b] in [[0.1, 0.25, 1.0], [0.7, 0.1, 0.0]] {
        let lower = develop_base([r, g, b - 0.0001], &p);
        let upper = develop_base([r, g, b + 0.0001], &p);
        for (a, b) in lower.into_iter().zip(upper) {
            assert!((a - b).abs() < 0.002, "discontinuity {a} to {b}");
        }
    }
}

#[test]
fn detail_preserves_transparent_edges_and_softening_does_not_invert_texture() {
    use etch_core::{wgpu, Engine, PreparedEdit};
    let Ok(mut engine) = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)) else {
        return;
    };
    // One pixel clarity radius. The first half is a low-contrast weave,
    // the second a flat field ending in a transparent black border.
    let pixels: Vec<u8> = (0..200 * 200)
        .flat_map(|i| {
            let x = i % 200;
            let value = if x < 100 && (i + i / 200) % 2 == 0 {
                144
            } else {
                128
            };
            if x >= 180 {
                [0, 0, 0, 0]
            } else {
                [value, value, value, 255]
            }
        })
        .collect();
    let photo = engine.upload(200, 200, &pixels);
    for (structure, sharpness) in [(-1.0, 0.0), (1.0, 0.0), (0.0, 1.0)] {
        let edit = PreparedEdit::from(&DevelopSettings {
            structure,
            sharpness,
            ..Default::default()
        });
        let bytes = engine.render_to_rgba8(&photo, &edit).unwrap();
        let at = |x: usize| bytes[(100 * 200 + x) * 4] as i32;
        assert!(
            (at(179) - 128).abs() <= 1,
            "transparent border affected detail"
        );
        let contrast = at(40) - at(41);
        if structure < 0.0 {
            assert!(
                (-1..16).contains(&contrast),
                "softened weave contrast {contrast}"
            );
        } else {
            assert!(contrast > 16, "detail did not increase texture");
        }
    }
}

fn grade(settings: serde_json::Value) -> etch_core::PreparedEdit {
    etch_core::PreparedEdit::from(&serde_json::from_value::<DevelopSettings>(settings).unwrap())
}

#[test]
fn opposing_wheel_levels_keep_a_neutral_ramp_ordered_at_every_balance() {
    use etch_core::reference::develop;
    use serde_json::json;
    for balance in [-1.0, -0.5, 0.0, 0.5, 1.0] {
        for shadows in [-1.0, 0.0, 1.0] {
            for midtones in [-1.0, 0.0, 1.0] {
                for highlights in [-1.0, 0.0, 1.0] {
                    let edit = grade(json!({"colorGrading": {
                        "shadows": {"l": shadows}, "midtones": {"l": midtones},
                        "highlights": {"l": highlights}, "balance": balance,
                    }}));
                    let mut last = -1.0;
                    for step in 0..=1024 {
                        let value = srgb_to_linear(step as f32 / 1024.0);
                        let [r, g, b] = develop([value; 3], &edit);
                        assert!(r + 1e-6 >= last && (0.0..=1.000001).contains(&r),
                            "tone reversal at {step}, balance {balance}, {shadows} {midtones} {highlights}");
                        assert!((r - g).abs() < 2e-6 && (g - b).abs() < 2e-6);
                        last = r;
                    }
                }
            }
        }
    }
}

#[test]
fn wheel_tint_retains_dark_colour_and_inactive_highlights_keep_hdr_headroom() {
    use etch_core::reference::develop;
    use serde_json::json;
    let dark = [0.003, 0.005, 0.008];
    let edit = grade(json!({"colorGrading":{"shadows":{"s":1.0, "h":0.08}}}));
    let result = develop(dark, &edit);
    assert!(result[0] > dark[0] * 1.5 && result[1] < dark[1]);
    assert!(result.iter().all(|v| *v > 0.0));
    let hdr = [6.0, 3.0, 2.0];
    assert_eq!(develop(hdr, &edit), develop(hdr, &grade(json!({}))));
}

#[test]
fn lifted_light_curve_has_no_colour_jump_at_the_near_black_cutoff() {
    use etch_core::reference::develop;
    use serde_json::json;
    let edit = grade(json!({"lightCurve":true,"curvePoints":{"master":[
        {"x":0.0,"y":0.1}, {"x":1.0,"y":1.0}
    ]}}));
    let black = develop([0.0; 3], &edit);
    for v in black {
        assert!((v - srgb_to_linear(0.10)).abs() < 1e-6);
    }
    let blue = |y: f32| develop([0.0, 0.0, y / 0.0722], &edit);
    let before = blue(0.00000999);
    let after = blue(0.00001001);
    for i in 0..3 {
        assert!((before[i] - after[i]).abs() < 0.00001);
        assert!((after[i] - black[i]).abs() < 0.001);
    }
}

#[test]
fn metal_ramp_stays_ordered_through_opposing_wheel_moves() {
    use etch_core::{wgpu, Engine};
    use serde_json::json;
    let Ok(mut engine) = pollster::block_on(Engine::new(&wgpu::Instance::default(), None)) else {
        return;
    };
    let pixels: Vec<u8> = (0..=255u8).flat_map(|v| [v, v, v, 255]).collect();
    let photo = engine.upload(256, 1, &pixels);
    for (s, m, h, b) in [(1, -1, 0, 1), (0, 1, -1, -1)] {
        let edit = grade(json!({"colorGrading":{
            "shadows":{"l":s}, "midtones":{"l":m}, "highlights":{"l":h}, "balance":b
        }}));
        let out = engine.render_to_rgba8(&photo, &edit).unwrap();
        let mut highest = 0;
        let mut peak = 0;
        for (idx, px) in out.chunks_exact(4).enumerate() {
            // Allow two codes of display dither, including adjacent opposite phases.
            assert!(px[0].saturating_add(2) >= highest, "inversion at {idx}");
            highest = highest.max(px[0]);
            peak = peak.max(px[0].abs_diff(idx as u8));
        }
        assert!(peak >= 10, "wheel range was lost");
    }
}
