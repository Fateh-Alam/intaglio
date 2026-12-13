// Same spatial filter as SharpenPass.ts. The cross taps are shared by
// noise reduction and sharpening. Colour and alpha limit edge bleed.
fn weighted_tap(tap: vec4<f32>, center: vec3<f32>, inv_range: f32) -> vec4<f32> {
  let delta = tap.rgb - center;
  let d = dot(delta, delta) * inv_range;
  let weight = tap.a / (1.0 + d * d);
  return vec4(tap.rgb * weight, weight);
}

// Apply local contrast as a bounded luminance gain. Strong transitions
// cannot create negative RGB, coloured fringes or an unbounded light rim.
fn detail_gain(c: vec3<f32>, delta: f32) -> vec3<f32> {
  let y = max(luma709(c), 0.003);
  let peak = max(c.r, max(c.g, c.b));
  let limit = select(0.72, 0.06 + 0.60 * max(1.0 - peak, 0.0), delta > 0.0);
  return c * (1.0 + delta / (y + abs(delta) / limit));
}

fn apply_detail(tex: texture_2d<f32>, s: sampler, uv: vec2<f32>, center: vec3<f32>,
                span: vec2<f32>, controls: vec3<f32>) -> vec3<f32> {
  let sharpness = controls.x;
  let structure = controls.y;
  let noise = controls.z;
  var color = center;
  if (sharpness != 0.0 || noise > 0.0) {
    let pixel = 1.0 / vec2<f32>(textureDimensions(tex));
    let dx = vec2(pixel.x, 0.0);
    let dy = vec2(0.0, pixel.y);
    let top = textureSampleLevel(tex, s, uv - dy, 0.0);
    let bottom = textureSampleLevel(tex, s, uv + dy, 0.0);
    let left = textureSampleLevel(tex, s, uv - dx, 0.0);
    let right = textureSampleLevel(tex, s, uv + dx, 0.0);
    if (noise > 0.0) {
      let range_sq = (0.0006 + 0.025 * max(0.0, luma709(color))) * (0.5 + 1.5 * noise);
      let inv_range = 1.0 / range_sq;
      var sum = vec4(color * 2.0, 2.0);
      sum += weighted_tap(top, color, inv_range) + weighted_tap(bottom, color, inv_range);
      sum += weighted_tap(left, color, inv_range) + weighted_tap(right, color, inv_range);
      sum += 0.5 * (weighted_tap(textureSampleLevel(tex, s, uv + dx - dy, 0.0), color, inv_range)
                  + weighted_tap(textureSampleLevel(tex, s, uv - dx - dy, 0.0), color, inv_range)
                  + weighted_tap(textureSampleLevel(tex, s, uv + dx + dy, 0.0), color, inv_range)
                  + weighted_tap(textureSampleLevel(tex, s, uv - dx + dy, 0.0), color, inv_range));
      color = mix(color, sum.rgb / sum.a, noise);
    }
    if (sharpness != 0.0) {
      let edge = (color - top.rgb) * top.a + (color - bottom.rgb) * bottom.a
               + (color - left.rgb) * left.a + (color - right.rgb) * right.a;
      color = detail_gain(color, luma709(edge) * sharpness * 0.5);
    }
  }
  if (structure != 0.0) {
    // Bilateral 1:2:1 kernel. Negative clarity interpolates toward the
    // filtered image without crossing it and reversing fine textures.
    let size = vec2<f32>(textureDimensions(tex));
    let photo_size = size / span;
    let radius = min(photo_size.x, photo_size.y) * 0.005;
    let x = vec2(radius / size.x, 0.0);
    let y = vec2(0.0, radius / size.y);
    let light = max(0.0, luma709(color));
    let inv_range = 1.0 / (0.001 + 0.24 * light);
    var sum = vec4(color * 4.0, 4.0);
    sum += 2.0 * (weighted_tap(textureSampleLevel(tex, s, uv + x, 0.0), color, inv_range)
                + weighted_tap(textureSampleLevel(tex, s, uv - x, 0.0), color, inv_range)
                + weighted_tap(textureSampleLevel(tex, s, uv + y, 0.0), color, inv_range)
                + weighted_tap(textureSampleLevel(tex, s, uv - y, 0.0), color, inv_range));
    sum += weighted_tap(textureSampleLevel(tex, s, uv + x + y, 0.0), color, inv_range)
         + weighted_tap(textureSampleLevel(tex, s, uv - x + y, 0.0), color, inv_range)
         + weighted_tap(textureSampleLevel(tex, s, uv + x - y, 0.0), color, inv_range)
         + weighted_tap(textureSampleLevel(tex, s, uv - x - y, 0.0), color, inv_range);
    let soft = sum.rgb / sum.a;
    if (structure < 0.0) {
      color = mix(color, soft, min(-structure, 1.0));
    } else {
      let midtones = smoothstep(0.0, 0.055, light) * (1.0 - smoothstep(0.55, 1.0, light));
      color = detail_gain(color, (light - luma709(soft)) * structure * (0.52 + 1.55 * midtones));
    }
  }
  return color;
}
