use super::*;

impl Engine {
    /// Only reduced counters are read back. A full check sums disjoint interiors,
    /// excluding tile halos, the comparison view and every inspection overlay.
    pub fn scopes(
        &mut self,
        photo: &Photo,
        edit: &PreparedEdit,
        full: bool,
    ) -> Result<Vec<u8>, EngineError> {
        self.signal_scopes(photo, edit, full, false)
    }

    pub fn signal_scopes(
        &mut self,
        photo: &Photo,
        edit: &PreparedEdit,
        full: bool,
        hdr: bool,
    ) -> Result<Vec<u8>, EngineError> {
        const BYTES: u64 = 148484 * 4;
        let (width, height) = edit.output_size(photo.width, photo.height);
        let scale = if full {
            1.0
        } else {
            (1024.0 / width.max(height) as f32).min(1.0)
        };
        let size = [width, height].map(|n| (n as f32 * scale).round().max(1.0) as u32);
        let pipeline = (if hdr {
            &self.hdr_scope_pipeline
        } else {
            &self.scope_pipeline
        })
        .get_or_init(|| {
            let shader = self
                .device
                .create_shader_module(wgpu::ShaderModuleDescriptor {
                    label: Some("Waveform and clipping"),
                    source: wgpu::ShaderSource::Wgsl(
                        include_str!("../../../../public/engine/scopes.wgsl").into(),
                    ),
                });
            self.device
                .create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
                    label: Some("Scope reduction"),
                    layout: None,
                    module: &shader,
                    entry_point: Some(if hdr { "hdr_scopes" } else { "scopes" }),
                    compilation_options: Default::default(),
                    cache: None,
                })
        })
        .clone();
        let result = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("Scope bins"),
            size: BYTES,
            usage: wgpu::BufferUsages::STORAGE | wgpu::BufferUsages::COPY_SRC,
            mapped_at_creation: false,
        });
        std::mem::swap(&mut self.images, &mut self.sample_images);
        let scan = self.each_tile(
            photo,
            edit,
            size,
            2048,
            hdr,
            full,
            || false,
            |engine, texture, [x, y, w, h], [dx, dy]| {
                let view = texture.create_view(&wgpu::TextureViewDescriptor {
                    format: Some(if hdr { WORKING_FORMAT } else { CREATIVE_FORMAT }),
                    ..Default::default()
                });
                let region = engine
                    .device
                    .create_buffer_init(&wgpu::util::BufferInitDescriptor {
                        label: None,
                        contents: bytemuck::cast_slice(&[dx, dy, w, h, x, y, size[0], size[1]]),
                        usage: wgpu::BufferUsages::UNIFORM,
                    });
                let group = engine.device.create_bind_group(&wgpu::BindGroupDescriptor {
                    label: None,
                    layout: &pipeline.get_bind_group_layout(0),
                    entries: &[
                        wgpu::BindGroupEntry {
                            binding: 0,
                            resource: wgpu::BindingResource::TextureView(&view),
                        },
                        wgpu::BindGroupEntry {
                            binding: 1,
                            resource: result.as_entire_binding(),
                        },
                        wgpu::BindGroupEntry {
                            binding: 2,
                            resource: region.as_entire_binding(),
                        },
                    ],
                });
                let mut encoder = new_encoder(&engine.device, "Scopes");
                {
                    let mut pass = encoder.begin_compute_pass(&Default::default());
                    pass.set_pipeline(&pipeline);
                    pass.set_bind_group(0, &group, &[]);
                    pass.dispatch_workgroups(w.div_ceil(8), h.div_ceil(8), 1);
                }
                engine.queue.submit([encoder.finish()]);
                Ok(())
            },
        );
        std::mem::swap(&mut self.images, &mut self.sample_images);
        scan?;
        let read = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: None,
            size: BYTES,
            usage: wgpu::BufferUsages::MAP_READ | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });
        let mut encoder = new_encoder(&self.device, "Scope readback");
        encoder.copy_buffer_to_buffer(&result, 0, &read, 0, BYTES);
        self.queue.submit([encoder.finish()]);
        read.slice(..).map_async(wgpu::MapMode::Read, |_| {});
        self.device
            .poll(wgpu::PollType::wait_indefinitely())
            .map_err(|e| EngineError(e.to_string()))?;
        let mapped = read
            .slice(..)
            .get_mapped_range()
            .map_err(|e| EngineError(e.to_string()))?;
        Ok(mapped.to_vec())
    }
}
