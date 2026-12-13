// Shared by Metal and browser WebGPU. Input is the final encoded signal.
// 4 waveforms of 128 x 256, vectorscope 128 x 128, 4 histograms, counts.
struct Region { offset: vec2<u32>, size: vec2<u32>, origin: vec2<u32>, full: vec2<u32> };
@group(0) @binding(0) var photo: texture_2d<f32>;
@group(0) @binding(1) var<storage,read_write> bins: array<atomic<u32>>;
@group(0) @binding(2) var<uniform> region: Region;
fn pq_code(value:f32)->f32 {
  let y=pow(clamp(value*0.0203,0.0,1.0),2610.0/16384.0);
  return pow((3424.0/4096.0+2413.0/128.0*y)/(1.0+2392.0/128.0*y),2523.0/32.0);
}
fn analyze(point:vec3u,hdr:bool) {
  if (any(point.xy >= region.size)) { return; }
  let c = textureLoad(photo,vec2<i32>(point.xy+region.offset),0);
  if (c.a == 0.0) { return; }
  var signal = c.rgb;
  var nits=0.0;
  if(hdr){
    let r=dot(c.rgb,vec3f(0.627404,0.329283,0.043313));
    let g=dot(c.rgb,vec3f(0.069097,0.919540,0.011363));
    let b=dot(c.rgb,vec3f(0.016391,0.088013,0.895596));
    signal=vec3f(pq_code(r),pq_code(g),pq_code(b));
    nits=203.0*max(max(r,g),b);
  }
  let rgb = vec3<u32>(round(clamp(signal,vec3f(0),vec3f(1)) * 255.0));
  var y = (2126u*rgb.r+7152u*rgb.g+722u*rgb.b+5000u)/10000u;
  if(hdr) {
    y=u32(round(255.0*pq_code(dot(c.rgb,vec3f(0.2126,0.7152,0.0722)))));
  }
  let values = vec4(y,rgb);
  let col = (point.x+region.origin.x)*128u/region.full.x;
  for (var k=0u;k<4u;k++) {
    atomicAdd(&bins[(k*256u+values[k])*128u+col],1u);
    atomicAdd(&bins[147456u+k*256u+values[k]],1u);
  }
  let cb = clamp(64 + (i32(rgb.b)-i32(y))*63/237,0,127);
  let cr = clamp(64 - (i32(rgb.r)-i32(y))*63/201,0,127);
  atomicAdd(&bins[131072u+u32(cr*128+cb)],1u);
  atomicAdd(&bins[148480u],1u);
  if(hdr){
    if(nits>203.0){atomicAdd(&bins[148481u],1u);}
    if(nits>=1000.0){atomicAdd(&bins[148482u],1u);}
    if(nits>=10000.0){atomicAdd(&bins[148483u],1u);}
    return;
  }
  if (any(rgb == vec3(255u))) { atomicAdd(&bins[148481u],1u); }
  if (all(rgb == vec3(0u))) { atomicAdd(&bins[148482u],1u); }
  if (all(rgb == vec3(255u))) { atomicAdd(&bins[148483u],1u); }
}

@compute @workgroup_size(8,8)
fn scopes(@builtin(global_invocation_id) point: vec3u){analyze(point,false);}
@compute @workgroup_size(8,8)
fn hdr_scopes(@builtin(global_invocation_id) point: vec3u){analyze(point,true);}
