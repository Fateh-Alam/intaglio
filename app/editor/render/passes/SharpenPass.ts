import * as THREE from 'three';
import { dimensionsFromRenderInput, RenderPass } from '../RenderPass';
import { EditorSettings } from '../../../types/editor';

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShader = `
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform vec2 uClarityOffset;
uniform float uSharpness;
uniform float uStructure;
uniform float uNoiseReduction;

varying vec2 vUv;

// Same edge-aware 3x3 filter as detail.wgsl. Compare linear RGB so a
// colour edge of equal luminance is protected too. Ignore transparent taps.
vec4 weightedTap(vec4 tap, vec3 center, float invRange) {
  vec3 delta = tap.rgb - center;
  float d = dot(delta, delta) * invRange;
  float weight = tap.a / (1.0 + d * d);
  return vec4(tap.rgb * weight, weight);
}

float luma709(vec3 color) {
  return dot(color, vec3(0.2126, 0.7152, 0.0722));
}

// Apply local contrast as a bounded luminance gain. Strong transitions
// cannot create negative RGB, coloured fringes or an unbounded light rim.
vec3 detailGain(vec3 c, float delta) {
  float y = max(luma709(c), 0.003);
  float peak = max(c.r, max(c.g, c.b));
  float limit = delta > 0.0 ? 0.06 + 0.60 * max(1.0 - peak, 0.0) : 0.72;
  return c * (1.0 + delta / (y + abs(delta) / limit));
}

void main() {
  vec4 texColor = texture2D(tDiffuse, vUv);
  vec3 color = texColor.rgb;
  vec2 dx = vec2(1.0 / uResolution.x, 0.0);
  vec2 dy = vec2(0.0, 1.0 / uResolution.y);

  if (uSharpness != 0.0 || uNoiseReduction > 0.0) {
    vec4 top = texture2D(tDiffuse, vUv + dy);
    vec4 bottom = texture2D(tDiffuse, vUv - dy);
    vec4 left = texture2D(tDiffuse, vUv - dx);
    vec4 right = texture2D(tDiffuse, vUv + dx);
    if (uNoiseReduction > 0.0) {
      float rangeSq = (0.0006 + 0.025 * max(0.0, dot(color, vec3(0.2126, 0.7152, 0.0722)))) * (0.5 + 1.5 * uNoiseReduction);
      float invRange = 1.0 / rangeSq;
      vec4 sum = vec4(color * 2.0, 2.0);
      sum += weightedTap(top, color, invRange) + weightedTap(bottom, color, invRange);
      sum += weightedTap(left, color, invRange) + weightedTap(right, color, invRange);
      sum += 0.5 * (weightedTap(texture2D(tDiffuse, vUv + dx + dy), color, invRange)
                   + weightedTap(texture2D(tDiffuse, vUv - dx + dy), color, invRange)
                   + weightedTap(texture2D(tDiffuse, vUv + dx - dy), color, invRange)
                   + weightedTap(texture2D(tDiffuse, vUv - dx - dy), color, invRange));
      color = mix(color, sum.rgb / sum.a, uNoiseReduction);
    }
    if (uSharpness != 0.0) {
      vec3 edge = (color - top.rgb) * top.a + (color - bottom.rgb) * bottom.a
               + (color - left.rgb) * left.a + (color - right.rgb) * right.a;
      color = detailGain(color, luma709(edge) * uSharpness * 0.5);
    }
  }

  if (uStructure != 0.0) {
    // Bilateral 1:2:1 kernel. Negative clarity interpolates toward the
    // filtered image without crossing it and reversing fine textures.
    vec2 x = vec2(uClarityOffset.x, 0.0);
    vec2 y = vec2(0.0, uClarityOffset.y);
    float light = max(0.0, luma709(color));
    float invRange = 1.0 / (0.001 + 0.24 * light);
    vec4 sum = vec4(color * 4.0, 4.0);
    sum += 2.0 * (weightedTap(texture2D(tDiffuse, vUv + x), color, invRange)
                + weightedTap(texture2D(tDiffuse, vUv - x), color, invRange)
                + weightedTap(texture2D(tDiffuse, vUv + y), color, invRange)
                + weightedTap(texture2D(tDiffuse, vUv - y), color, invRange));
    sum += weightedTap(texture2D(tDiffuse, vUv + x + y), color, invRange)
         + weightedTap(texture2D(tDiffuse, vUv - x + y), color, invRange)
         + weightedTap(texture2D(tDiffuse, vUv + x - y), color, invRange)
         + weightedTap(texture2D(tDiffuse, vUv - x - y), color, invRange);
    vec3 soft = sum.rgb / sum.a;
    if (uStructure < 0.0) {
      color = mix(color, soft, min(-uStructure, 1.0));
    } else {
      float midtones = smoothstep(0.0, 0.055, light) * (1.0 - smoothstep(0.55, 1.0, light));
      color = detailGain(color, (light - luma709(soft)) * uStructure * (0.52 + 1.55 * midtones));
    }
  }
  gl_FragColor = vec4(color, texColor.a);
}
`;

export class SharpenPass extends RenderPass {
  private material: THREE.ShaderMaterial;
  private tiled = false;

  constructor() {
    super();
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uSharpness: { value: 0.0 },
        uStructure: { value: 0.0 },
        uNoiseReduction: { value: 0.0 },
        uClarityOffset: { value: new THREE.Vector2(0.005, 0.005) }
      }
    });
    this.fsQuad.material = this.material;
  }

  public setup() {}

  public override setViewOffset(fullWidth: number, fullHeight: number, _x: number, _y: number, width: number, height: number) {
    // Clarity reaches 0.5% of the whole cropped photo, even inside a tile.
    const radius = 0.005 * Math.min(fullWidth, fullHeight);
    this.material.uniforms.uClarityOffset.value.set(radius / width, radius / height);
    this.tiled = true;
  }

  public override clearViewOffset() {
    this.tiled = false;
  }

  public updateUniforms(settings: EditorSettings) {
    const noise = THREE.MathUtils.clamp(settings.noiseReduction || 0, 0, 1);
    this.material.uniforms.uSharpness.value = settings.sharpness || 0;
    this.material.uniforms.uStructure.value = settings.structure || 0;
    this.material.uniforms.uNoiseReduction.value = noise;
    this.enabled = Math.max(Math.abs(settings.sharpness || 0), Math.abs(settings.structure || 0), noise) > 0.001;
  }

  public render(
    renderer: THREE.WebGLRenderer,
    readBuffer: THREE.WebGLRenderTarget | THREE.Texture,
    writeBuffer: THREE.WebGLRenderTarget | null
  ) {
    const dimensions = dimensionsFromRenderInput(readBuffer);
    this.material.uniforms.tDiffuse.value = (readBuffer as THREE.WebGLRenderTarget).texture ?? readBuffer;
    this.material.uniforms.uResolution.value.set(dimensions.width, dimensions.height);
    if (!this.tiled) {
      const radius = 0.005 * Math.min(dimensions.width, dimensions.height);
      this.material.uniforms.uClarityOffset.value.set(radius / dimensions.width, radius / dimensions.height);
    }
    renderer.setRenderTarget(writeBuffer);
    renderer.clear();
    this.fsQuad.render(renderer);
  }

  public override dispose() {
    this.material.dispose();
    super.dispose();
  }
}
