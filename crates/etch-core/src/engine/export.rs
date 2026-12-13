//! Offscreen export operates on a frozen edit with top-down coordinates.
//! Each tile has a private halo. Only its valid interior is delivered.
use super::*;

impl Engine {
    pub fn release_export_images(&mut self) {
        self.images = RenderImages::default();
        self.brush_cache.clear();
        self.exposure = None;
        self.set_lut(None);
        self.retain_creative_atlases(&[]);
    }

    /// Streams tiles to a caller-owned sink. Linear tiles contain little
    /// endian RGBA16F. Standard output contains sRGB RGBA8.
    pub fn export_tiles(
        &mut self,
        photo: &Photo,
        edit: &PreparedEdit,
        size: [u32; 2],
        tile_edge: u32,
        linear: bool,
        cancelled: impl Fn() -> bool,
        mut accept: impl FnMut([u32; 4], &[u8], usize) -> Result<(), EngineError>,
    ) -> Result<(), EngineError> {
        self.each_tile(
            photo,
            edit,
            size,
            tile_edge,
            linear,
            true,
            cancelled,
            |engine, texture, rect, [x, y]| {
                let bytes = engine.read_rgba8(
                    new_encoder(&engine.device, "Export tile"),
                    texture,
                    (texture.width(), texture.height()),
                    false,
                )?;
                let bpp = if linear { 8 } else { 4 };
                let start = ((y * texture.width() + x) * bpp) as usize;
                accept(rect, &bytes[start..], (texture.width() * bpp) as usize)
            },
        )
    }

    pub(super) fn each_tile(
        &mut self,
        photo: &Photo,
        edit: &PreparedEdit,
        size: [u32; 2],
        tile_edge: u32,
        linear: bool,
        require_original: bool,
        cancelled: impl Fn() -> bool,
        mut consume: impl FnMut(&Engine, &wgpu::Texture, [u32; 4], [u32; 2]) -> Result<(), EngineError>,
    ) -> Result<(), EngineError> {
        let [width, height] = size;
        if width == 0 || height == 0 || u64::from(width) * u64::from(height) > 150_000_000 {
            return Err(EngineError("Invalid output size.".into()));
        }
        let fx = edit.preview_effects();
        let limit = self.device.limits().max_texture_dimension_2d;
        let source = edit.output_size(photo.width, photo.height);
        let ratio = (width as f32 / source.0 as f32)
            .max(height as f32 / source.1 as f32)
            .max(1.0);
        let pad = ((fx.local_padding as f32 * ratio
            + (fx.relative_reach[0] * width as f32).max(fx.relative_reach[1] * height as f32))
        .ceil() as u32)
            .min(limit)
            .next_multiple_of(4);
        // Fit previews may use the resident proxy. Final output must sample
        // the original even when reducing a large negative to a small print.
        let large = photo.large.as_ref().filter(|_| require_original);
        let tile_edge = if large.is_some() {
            let reduction = (source.0 as f32 / width as f32).max(source.1 as f32 / height as f32);
            tile_edge.min(((3072.0 / reduction) as u32).max(32))
        } else {
            tile_edge
        };
        let full = fx.full_frame || width.max(height) <= tile_edge;
        let edge = if full {
            width.max(height)
        } else {
            tile_edge.max(32).next_multiple_of(4)
        };
        if edge > limit
            || (!full && edge + 2 * pad > limit)
            || (full && u64::from(width) * u64::from(height) > 40_000_000)
        {
            return Err(EngineError(
                "This effect needs a larger full-frame surface.".into(),
            ));
        }
        let format = if linear {
            WORKING_FORMAT
        } else {
            wgpu::TextureFormat::Rgba8UnormSrgb
        };

        let mut tile = edit.clone();
        tile.params.rect = [-1.0, -1.0, 1.0, 1.0];
        for y in (0..height).step_by(edge as usize) {
            for x in (0..width).step_by(edge as usize) {
                if cancelled() {
                    return Err(EngineError("Export cancelled.".into()));
                }
                let (w, h) = (edge.min(width - x), edge.min(height - y));
                let (left, top) = (x.saturating_sub(pad), y.saturating_sub(pad));
                let (tw, th) = (
                    (x + w + pad).min(width) - left,
                    (y + h + pad).min(height) - top,
                );
                tile.params.output_window = [
                    left as f32 / width as f32,
                    top as f32 / height as f32,
                    tw as f32 / width as f32,
                    th as f32 / height as f32,
                ];
                let texture = self.device.create_texture(&wgpu::TextureDescriptor {
                    label: Some("Export tile"),
                    size: wgpu::Extent3d {
                        width: tw,
                        height: th,
                        depth_or_array_layers: 1,
                    },
                    mip_level_count: 1,
                    sample_count: 1,
                    dimension: wgpu::TextureDimension::D2,
                    format,
                    usage: wgpu::TextureUsages::RENDER_ATTACHMENT
                        | wgpu::TextureUsages::COPY_SRC
                        | wgpu::TextureUsages::TEXTURE_BINDING,
                    view_formats: if linear { &[] } else { &[CREATIVE_FORMAT] },
                });
                let original = if let Some(large) = large {
                    tile.params.geometry2[2] = photo.width as f32 / photo.height as f32;
                    let needed = source::needed_source(&tile.params, photo.width, photo.height);
                    if needed.width.max(needed.height) > limit
                        || u64::from(needed.width) * u64::from(needed.height) > 40_000_000
                    {
                        return Err(EngineError(
                            "This transform needs a larger source surface.".into(),
                        ));
                    }
                    let cap = limit.min(needed.width.max(needed.height).max(4096));
                    let view = self.resident_view(photo, large, &mut tile.params, needed, cap);
                    Some(Photo {
                        view,
                        large: None,
                        width: photo.width,
                        height: photo.height,
                    })
                } else {
                    None
                };
                self.render(
                    original.as_ref().unwrap_or(photo),
                    &tile,
                    &texture.create_view(&Default::default()),
                    (tw, th),
                    format,
                    wgpu::Color::TRANSPARENT,
                )?;
                consume(self, &texture, [x, y, w, h], [x - left, y - top])?;
            }
        }
        Ok(())
    }
}
