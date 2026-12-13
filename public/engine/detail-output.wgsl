@group(0) @binding(5) var output_image: texture_storage_2d<rgba8unorm,write>;
@group(0) @binding(6) var<uniform> detail: vec4<f32>;

@compute @workgroup_size(8,8)
fn finish(@builtin(global_invocation_id) id:vec3<u32>) {
  let size=textureDimensions(source);
  if(any(id.xy>=size)){return;}
  let uv=(vec2<f32>(id.xy)+0.5)/vec2<f32>(size);
  let c=textureLoad(source,vec2<i32>(id.xy),0);
  let filtered=apply_detail(source,source_sampler,uv,c.rgb,vec2(1.0),detail.xyz);
  let pixel=vec2<f32>(f32(id.x),f32(size.y-id.y-1u));
  textureStore(output_image,vec2<i32>(id.xy),vec4(encode_display(filtered,pixel,1.0),c.a));
}
