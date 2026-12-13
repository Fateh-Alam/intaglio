//! Logical-grid dispatch and small ordered-dither lookup tables.
use std::sync::OnceLock;

use crate::creative::PreparedCreative;

type Tap = (isize, isize, f64);

fn diffusion(method: &str) -> Option<(f64, &'static [Tap])> {
    Some(match method {
        "floyd" => (16.0, &[(1, 0, 7.0), (-1, 1, 3.0), (0, 1, 5.0), (1, 1, 1.0)]),
        "atkinson" => (
            8.0,
            &[
                (1, 0, 1.0),
                (2, 0, 1.0),
                (-1, 1, 1.0),
                (0, 1, 1.0),
                (1, 1, 1.0),
                (0, 2, 1.0),
            ],
        ),
        "burkes" => (
            32.0,
            &[
                (1, 0, 8.0),
                (2, 0, 4.0),
                (-2, 1, 2.0),
                (-1, 1, 4.0),
                (0, 1, 8.0),
                (1, 1, 4.0),
                (2, 1, 2.0),
            ],
        ),
        "stucki" => (
            42.0,
            &[
                (1, 0, 8.0),
                (2, 0, 4.0),
                (-2, 1, 2.0),
                (-1, 1, 4.0),
                (0, 1, 8.0),
                (1, 1, 4.0),
                (2, 1, 2.0),
                (-2, 2, 1.0),
                (-1, 2, 2.0),
                (0, 2, 4.0),
                (1, 2, 2.0),
                (2, 2, 1.0),
            ],
        ),
        "jarvis" => (
            48.0,
            &[
                (1, 0, 7.0),
                (2, 0, 5.0),
                (-2, 1, 3.0),
                (-1, 1, 5.0),
                (0, 1, 7.0),
                (1, 1, 5.0),
                (2, 1, 3.0),
                (-2, 2, 1.0),
                (-1, 2, 3.0),
                (0, 2, 5.0),
                (1, 2, 3.0),
                (2, 2, 1.0),
            ],
        ),
        "sierra" => (
            32.0,
            &[
                (1, 0, 5.0),
                (2, 0, 3.0),
                (-2, 1, 2.0),
                (-1, 1, 4.0),
                (0, 1, 5.0),
                (1, 1, 4.0),
                (2, 1, 2.0),
                (-1, 2, 2.0),
                (0, 2, 3.0),
                (1, 2, 2.0),
            ],
        ),
        "sierra2" => (
            16.0,
            &[
                (1, 0, 4.0),
                (2, 0, 3.0),
                (-2, 1, 1.0),
                (-1, 1, 2.0),
                (0, 1, 3.0),
                (1, 1, 2.0),
                (2, 1, 1.0),
            ],
        ),
        "sierraLite" => (4.0, &[(1, 0, 2.0), (-1, 1, 1.0), (0, 1, 1.0)]),
        _ => return None,
    })
}

fn bayer_size(method: &str) -> Option<i32> {
    match method {
        "bayer2" => Some(2),
        "bayer4" => Some(4),
        "bayer8" => Some(8),
        "bayer16" => Some(16),
        _ => None,
    }
}

pub(crate) fn known_method(method: &str) -> bool {
    bayer_size(method).is_some()
        || diffusion(method).is_some()
        || matches!(
            method,
            "dots" | "radial" | "horizontal" | "vertical" | "diagonal" | "noise" | "blueNoise"
        )
}

fn fract(value: f64) -> f64 {
    value - value.floor()
}

fn white_noise(x: i32, y: i32) -> f64 {
    let hash = (x as u32)
        .wrapping_mul(374761393)
        .wrapping_add((y as u32).wrapping_mul(668265263));
    f64::from((hash ^ (hash >> 13)).wrapping_mul(1274126177)) / 4294967296.0
}

fn blue_noise() -> &'static [f64; 256] {
    static MATRIX: OnceLock<[f64; 256]> = OnceLock::new();
    MATRIX.get_or_init(|| {
        let score = |index: usize| {
            let x = (index % 16) as i32;
            let y = (index / 16) as i32;
            let neighbors = white_noise((x - 1) & 15, y)
                + white_noise((x + 1) & 15, y)
                + white_noise(x, (y - 1) & 15)
                + white_noise(x, (y + 1) & 15);
            white_noise(x, y) - neighbors * 0.25
        };
        let mut ranks: Vec<_> = (0..256).collect();
        ranks.sort_by(|&a, &b| score(a).total_cmp(&score(b)));
        let mut matrix = [0.0; 256];
        for (rank, index) in ranks.into_iter().enumerate() {
            matrix[index] = (rank as f64 + 0.5) / 256.0;
        }
        matrix
    })
}

fn threshold(method: &str, x: i32, y: i32) -> f64 {
    if let Some(size) = bayer_size(method) {
        let quad = [0, 2, 3, 1];
        let mut rank = 0;
        let mut n = 1;
        while n < size {
            rank = rank * 4 + quad[usize::from(x & n != 0) + 2 * usize::from(y & n != 0)];
            n *= 2;
        }
        return (f64::from(rank) + 0.5) / f64::from(size * size);
    }
    match method {
        "dots" => {
            let a = fract(f64::from(x) / 7.0) - 0.5;
            let b = fract(f64::from(y) / 7.0) - 0.5;
            ((a * a + b * b) * 3.3).min(1.0)
        }
        "radial" => fract(f64::from(x).hypot(f64::from(y)) / 6.0),
        "horizontal" => fract(f64::from(y) / 4.0),
        "vertical" => fract(f64::from(x) / 4.0),
        "diagonal" => fract(f64::from(x + y) / 6.0),
        "noise" => white_noise(x, y),
        "blueNoise" => blue_noise()[((x & 15) + (y & 15) * 16) as usize],
        _ => 0.5,
    }
}

fn luma([r, g, b]: [f64; 3]) -> f64 {
    0.2126 * r + 0.7152 * g + 0.0722 * b
}

pub(crate) fn grid_size((width, height): (u32, u32), layer: &PreparedCreative) -> (u32, u32) {
    let (w, h) = (f64::from(width), f64::from(height));
    let logical = if layer.effect == "dither" {
        layer.size * w.min(h) / 720.0
    } else {
        w.max(h) / 1024.0
    };
    let cell = 1.0_f64.max(logical).max((w * h).sqrt() / 1024.0);
    (
        (w / cell).round().max(1.0) as u32,
        (h / cell).round().max(1.0) as u32,
    )
}

/// Only method constants are prepared on the host. Neither the logical
/// grid nor the error field crosses the GPU boundary.
pub(crate) fn plan(layer: &PreparedCreative, (w, h): (u32, u32)) -> (Vec<[f32; 4]>, [u32; 3], u64) {
    let mut p = vec![[0f32; 4]; 4];
    if layer.effect == "pixel-sort" {
        let vertical = layer.angle.abs() > 45. && layer.angle.abs() < 135.;
        let reverse = layer.angle < -45. || layer.angle >= 135.;
        p[0][0] = 1.;
        p[3] = [
            vertical as u8 as f32,
            reverse as u8 as f32,
            (layer.size * f64::from(w.min(h)) / 190.).round().max(2.) as f32,
            (layer.detail * 255.) as f32,
        ];
        return (p, [if vertical { w } else { h }, 1, 1], 16);
    }
    let mono = matches!(
        layer.palette.as_str(),
        "mono" | "gray4" | "gray8" | "gameboy" | "amber" | "sepia" | "blueprint"
    );
    p[0] = [
        0.,
        layer.colors.len() as f32,
        mono as u8 as f32,
        layer.invert as u8 as f32,
    ];
    for color in &layer.colors {
        let [r, g, b] = color.map(f32::from);
        p.push([r, g, b, luma(color.map(f64::from)) as f32]);
    }
    if let Some((divisor, taps)) = diffusion(&layer.dither) {
        p[1][0] = taps.len() as f32;
        for &(x, y, v) in taps {
            p.push([x as f32, y as f32, (v * layer.detail / divisor) as f32, 0.]);
        }
        return (
            p,
            [1, 1, (w * h).div_ceil(4096)],
            16 * (1 + u64::from(w * h)),
        );
    }
    let (s, c) = layer.angle.to_radians().sin_cos();
    let n = match layer.dither.as_str() {
        "dots" => 7,
        "diagonal" => 6,
        "radial" => -1,
        "noise" => 0,
        _ => 16,
    };
    p[1][1] = (layer.detail
        * if layer.palette == "original" {
            51.
        } else {
            255.
        }) as f32;
    p[2] = [
        c as f32,
        s as f32,
        (layer.phase * f64::from(bayer_size(&layer.dither).unwrap_or(16))) as f32,
        n as f32,
    ];
    for y in 0..n {
        for x in 0..n {
            p.push([threshold(&layer.dither, x, y) as f32, 0., 0., 0.]);
        }
    }
    (p, [w.div_ceil(64), h, 1], 16)
}
