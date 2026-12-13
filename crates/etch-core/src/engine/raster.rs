use super::*;
impl Engine {
    pub(super) fn process_grid(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        texture: &wgpu::Texture,
        grid: (u32, u32),
        layer: &PreparedCreative,
    ) -> wgpu::TextureView {
        let pipeline = self.raster_pipeline.get_or_init(|| {
            let shader = self
                .device
                .create_shader_module(wgpu::ShaderModuleDescriptor {
                    label: Some("Dither and pixel sort"),
                    source: wgpu::ShaderSource::Wgsl(
                        include_str!("../../../../public/engine/raster.wgsl").into(),
                    ),
                });
            self.device
                .create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                    label: Some("Creative grid"),
                    layout: None,
                    module: &shader,
                    entry_point: Some("raster"),
                    compilation_options: Default::default(),
                    cache: None,
                })
        });
        let (params, [nx, ny, passes], bytes) = crate::creative_raster::plan(layer, grid);
        let input = texture.create_view(&Default::default());
        let out = self
            .device
            .create_texture(&wgpu::TextureDescriptor {
                label: Some("Processed pattern"),
                size: texture.size(),
                mip_level_count: 1,
                sample_count: 1,
                dimension: wgpu::TextureDimension::D2,
                format: CREATIVE_FORMAT,
                usage: wgpu::TextureUsages::TEXTURE_BINDING | wgpu::TextureUsages::STORAGE_BINDING,
                view_formats: &[],
            })
            .create_view(&Default::default());
        let controls = self
            .device
            .create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some("Grid constants"),
                contents: bytemuck::cast_slice(&params),
                usage: wgpu::BufferUsages::STORAGE,
            });
        let errors = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("Diffusion errors"),
            size: bytes,
            usage: wgpu::BufferUsages::STORAGE,
            mapped_at_creation: false,
        });
        let group = self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout: &pipeline.get_bind_group_layout(0),
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: wgpu::BindingResource::TextureView(&input),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&out),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: controls.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 3,
                    resource: errors.as_entire_binding(),
                },
            ],
        });
        let mut pass = encoder.begin_compute_pass(&wgpu::ComputePassDescriptor {
            label: Some("Process pattern"),
            timestamp_writes: None,
        });
        pass.set_pipeline(pipeline);
        pass.set_bind_group(0, &group, &[]);
        for _ in 0..passes {
            pass.dispatch_workgroups(nx, ny, 1);
        }
        out
    }
}
