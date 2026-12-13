import type { EditorSettings } from "../../../types/editor";
import { GlowPass } from "./GlowPass";

const brightPassFragmentShader = `
uniform sampler2D tDiffuse;
uniform vec4 uGrid;
uniform float uThreshold;
varying vec2 vUv;

float linearToSrgbScalar(float c) {
  c = max(c, 0.0);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}

void main() {
  vec4 texColor = texture2D(tDiffuse, (vUv - uGrid.zw) / uGrid.xy);
  float luma = dot(max(texColor.rgb, vec3(0.0)), vec3(0.2126, 0.7152, 0.0722));
  float lumaSrgb = linearToSrgbScalar(luma);
  float weight = smoothstep(max(0.0, uThreshold - 0.12), uThreshold + 0.08, lumaSrgb);
  gl_FragColor = vec4(texColor.rgb * weight, texColor.a);
}
`;

const compositeFragmentShader = `
uniform sampler2D tDiffuse;
uniform vec4 uGrid;
uniform sampler2D tGlow;
uniform float uStrength;
varying vec2 vUv;

void main() {
  vec4 baseColor = texture2D(tDiffuse, vUv);
  vec4 bloomColor = texture2D(tGlow, vUv * uGrid.xy + uGrid.zw);

  // Additive blending for bloom
  // Deposit light into the remaining highlight range without clipping
  // channel detail or pulling values above reference white back down.
  vec3 light = max(bloomColor.rgb * uStrength, vec3(0.0));
  vec3 room = 1.0 - clamp(baseColor.rgb, 0.0, 1.0);
  gl_FragColor = vec4(baseColor.rgb + room * (1.0 - exp(-light)), baseColor.a);
}
`;

export class BloomPass extends GlowPass {
  constructor() { super(brightPassFragmentShader, compositeFragmentShader); }

  updateUniforms(settings: EditorSettings) {
    this.strength.value = settings.bloom ?? 0;
    this.enabled = this.strength.value > 0;
    this.radius = settings.bloomRadius ?? 1;
    this.threshold.value = settings.bloomThreshold ?? 0.8;
  }
}
