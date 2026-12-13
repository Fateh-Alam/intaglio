//! Import into the same sRGB working space as the web editor. The original
//! encoded photograph stays in the document with its embedded profile.

use moxcms::{ColorProfile, Layout, RenderingIntent, TransformOptions};

pub fn import_profiled_rgba(rgba: Vec<u8>, icc: &[u8]) -> Result<Vec<u8>, moxcms::CmsError> {
    let source = ColorProfile::new_from_slice(icc)?;
    let target = ColorProfile::new_srgb();
    let options = TransformOptions {
        rendering_intent: RenderingIntent::RelativeColorimetric,
        // Match browser matrix-profile conversion closely in dark colors,
        // where fixed-point rounding can step over an 8-bit output boundary.
        prefer_fixed_point: false,
        ..Default::default()
    };
    // Keep dark tones precise through the profile transform. Rounding the
    // transfer curve to 8 bits early is especially visible after a film lift.
    let transform = source.create_transform_16bit(Layout::Rgba, &target, Layout::Rgba, options)?;
    let mut output = rgba;
    const BLOCK: usize = 4 * 16_384;
    let mut input = vec![0u16; BLOCK.min(output.len())];
    let mut converted = vec![0u16; input.len()];
    for block in output.chunks_mut(BLOCK) {
        let n = block.len();
        for (dst, src) in input.iter_mut().zip(block.iter()) {
            *dst = u16::from(*src) * 257;
        }
        transform.transform(&input[..n], &mut converted[..n])?;
        for (i, dst) in block.iter_mut().enumerate() {
            if i % 4 != 3 {
                *dst = ((u32::from(converted[i]) + 128) / 257) as u8;
            }
        }
    }
    Ok(output)
}
