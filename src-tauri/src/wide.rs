//! Keep embedded matrix profiles and BT.2020/PQ data in extended linear sRGB.
//! Convert at the very end for each requested export. Float textures allow
//! both negative components (out of sRGB gamut) and highlights above 1.
use image::ImageDecoder;
use moxcms::ColorProfile;

pub(crate) enum Frame {
    Standard(image::RgbaImage),
    Extended(u32, u32, Vec<u16>),
}
impl Frame {
    pub fn dimensions(&self) -> (u32, u32) {
        match self {
            Self::Standard(img) => img.dimensions(),
            Self::Extended(w, h, _) => (*w, *h),
        }
    }
    pub fn upload(self, engine: &etch_core::Engine) -> etch_core::Photo {
        match self {
            Self::Standard(img) => engine.upload_owned(img.width(), img.height(), img.into_raw()),
            Self::Extended(w, h, pixels) => engine.upload_extended(w, h, pixels),
        }
    }
}

fn png_transfer(bytes: &[u8]) -> Option<[u8; 4]> {
    let mut chunks = bytes.strip_prefix(b"\x89PNG\r\n\x1a\n")?;
    while chunks.len() >= 12 {
        let len = u32::from_be_bytes(chunks[..4].try_into().ok()?) as usize;
        let block = chunks.get(..len.checked_add(12)?)?;
        match &block[4..8] {
            b"cICP" if len == 4 => return block[8..12].try_into().ok(),
            b"IDAT" | b"IEND" => break,
            _ => {}
        }
        chunks = &chunks[block.len()..];
    }
    None
}
fn eotf(code: f32) -> f32 {
    let t = code.powf(32. / 2523.);
    ((t - 3424. / 4096.).max(0.) / (2413. / 128. - 2392. / 128. * t)).powf(16384. / 2610.) / 0.0203
}

pub(crate) fn decode(bytes: &[u8]) -> Result<Frame, String> {
    let mut decoder = image::ImageReader::new(std::io::Cursor::new(bytes))
        .with_guessed_format()
        .map_err(|e| e.to_string())?
        .into_decoder()
        .map_err(|e| e.to_string())?;
    let profile = decoder.icc_profile().map_err(|e| e.to_string())?;
    let transfer = png_transfer(bytes);
    let pq = transfer == Some([9, 16, 0, 1]);
    let p3 = transfer == Some([12, 13, 0, 1]);
    let (w, h) = decoder.dimensions();
    if u64::from(w) * u64::from(h) > 150_000_000 {
        return Err("Photo exceeds the working limit.".into());
    }
    if !p3
        && !pq
        && profile.is_none()
        && decoder.color_type().bits_per_pixel() / u16::from(decoder.color_type().channel_count())
            <= 8
    {
        return super::native_viewport::decode_photo(bytes).map(Frame::Standard);
    }
    let src = if p3 {
        ColorProfile::new_display_p3()
    } else if let Some(icc) = profile {
        ColorProfile::new_from_slice(&icc).map_err(|e| e.to_string())?
    } else {
        ColorProfile::new_srgb()
    };
    if !pq && !src.is_matrix_shaper() {
        return super::native_viewport::decode_photo(bytes).map(Frame::Standard);
    }
    let matrix = if pq {
        [
            [1.660491, -0.587641, -0.072850],
            [-0.124550, 1.132900, -0.008349],
            [-0.018151, -0.100579, 1.118730],
        ]
    } else {
        src.transform_matrix(&ColorProfile::new_srgb())
            .v
            .map(|row| row.map(|v| v as f32))
    };
    if !matrix
        .iter()
        .flatten()
        .all(|v| v.is_finite() && v.abs() < 100.)
    {
        return Err("Invalid colour profile.".into());
    }
    let mut tables = Vec::new();
    for trc in [&src.red_trc, &src.green_trc, &src.blue_trc] {
        let curve = trc
            .as_ref()
            .ok_or("Incomplete RGB profile.")?
            .make_linear_evaluator()
            .map_err(|e| e.to_string())?;
        tables.push(
            (0..=65535)
                .map(|i| {
                    let v = i as f32 / 65535.;
                    if pq {
                        eotf(v)
                    } else {
                        curve.evaluate_value(v)
                    }
                })
                .collect::<Vec<_>>(),
        );
    }
    let orientation = decoder.orientation().map_err(|e| e.to_string())?;
    let mut img = image::DynamicImage::from_decoder(decoder).map_err(|e| e.to_string())?;
    img.apply_orientation(orientation);
    let (w, h) = (img.width(), img.height());
    let mut pixels = img.into_rgba16().into_raw();
    for pixel in pixels.chunks_exact_mut(4) {
        let [r, g, b]: [f32; 3] = std::array::from_fn(|i| tables[i][pixel[i] as usize]);
        for (x, row) in pixel.iter_mut().zip(matrix) {
            *x = half::f16::from_f32(row[0] * r + row[1] * g + row[2] * b).to_bits();
        }
        pixel[3] = half::f16::from_f32(pixel[3] as f32 / 65535.).to_bits();
    }
    Ok(Frame::Extended(w, h, pixels))
}
