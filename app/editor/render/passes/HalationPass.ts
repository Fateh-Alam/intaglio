import type { EditorSettings } from "../../../types/editor";
import { GlowPass } from "./GlowPass";
import { hexRgb } from "../../effects/settings";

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
  // Halation is driven by bright highlights bleeding through the red emulsion layer.
  // Threshold in perceptual sRGB brightness so 70% corresponds to real display highlights.
  float rSrgb = linearToSrgbScalar(texColor.r);
  float weight = smoothstep(max(0.0, uThreshold - 0.08), uThreshold + 0.10, rSrgb);
  gl_FragColor = vec4(texColor.rgb * weight, texColor.a);
}
`;

const compositeFragmentShader = `
uniform sampler2D tDiffuse;
uniform vec4 uGrid;
uniform sampler2D tGlow;
uniform float uStrength;
uniform vec3 uHaloTint;
varying vec2 vUv;

void main() {
  vec4 baseColor = texture2D(tDiffuse, vUv);
  vec4 haloColor = texture2D(tGlow, vUv * uGrid.xy + uGrid.zw);

  // Halation produces an orange/red glow
  vec3 haloTint = uHaloTint * haloColor.r;

  // HDR-safe screen blend mode so super-bright linear values don't invert
  vec3 clampedBase = clamp(baseColor.rgb, 0.0, 1.0);
  vec3 light = max(haloTint * uStrength, vec3(0.0));
  vec3 finalColor = baseColor.rgb + (1.0 - exp(-light)) * (1.0 - clampedBase);

  gl_FragColor = vec4(finalColor, baseColor.a);
}
`;

export class HalationPass extends GlowPass {
  constructor() { super(brightPassFragmentShader, compositeFragmentShader); }

  updateUniforms(settings: EditorSettings) {
    this.strength.value = settings.halation ?? 0;
    this.enabled = this.strength.value > 0;
    this.radius = settings.halationRadius ?? 1;
    this.threshold.value = settings.halationThreshold ?? 0.7;
    const tint = settings.filmStock ? hexRgb(settings.filmStock.haloColor) : [1, 0.36, 0.08] as const;
    this.tint.set(tint[0], tint[1], tint[2]);
  }
}
