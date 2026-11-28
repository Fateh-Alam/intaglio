import * as THREE from 'three';
import { dimensionsFromRenderInput, RenderPass } from '../RenderPass';
import { EditorSettings } from '../../../types/editor';
import { PRO_RENDER_TARGET_OPTIONS } from '../PingPongTarget';
import { hexRgb } from '../../effects/settings';
import { glowAxis } from '../glowLayout';

const brightPassVertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const brightPassFragmentShader = `
uniform sampler2D tDiffuse;
uniform float uThreshold;
varying vec2 vUv;

float linearToSrgbScalar(float c) {
  c = max(c, 0.0);
  return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1.0 / 2.4) - 0.055;
}

void main() {
  vec4 texColor = texture2D(tDiffuse, vUv);
  // Halation is driven by bright highlights bleeding through the red emulsion layer.
  // Threshold in perceptual sRGB brightness so 70% corresponds to real display highlights.
  float rSrgb = linearToSrgbScalar(texColor.r);
  float weight = smoothstep(max(0.0, uThreshold - 0.08), uThreshold + 0.10, rSrgb);
  gl_FragColor = vec4(texColor.rgb * weight, texColor.a);
}
`;

const blurVertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const blurFragmentShader = `
uniform sampler2D tDiffuse;
uniform vec2 uDirection;
uniform vec2 uResolution;
varying vec2 vUv;

void main() {
  vec2 texel = 1.0 / uResolution;
  vec4 color = vec4(0.0);
  
  // 9-tap Gaussian
  color += texture2D(tDiffuse, vUv - 4.0 * texel * uDirection) * 0.016216;
  color += texture2D(tDiffuse, vUv - 3.0 * texel * uDirection) * 0.054054;
  color += texture2D(tDiffuse, vUv - 2.0 * texel * uDirection) * 0.1216216;
  color += texture2D(tDiffuse, vUv - 1.0 * texel * uDirection) * 0.1945945;
  color += texture2D(tDiffuse, vUv) * 0.227027;
  color += texture2D(tDiffuse, vUv + 1.0 * texel * uDirection) * 0.1945945;
  color += texture2D(tDiffuse, vUv + 2.0 * texel * uDirection) * 0.1216216;
  color += texture2D(tDiffuse, vUv + 3.0 * texel * uDirection) * 0.054054;
  color += texture2D(tDiffuse, vUv + 4.0 * texel * uDirection) * 0.016216;

  gl_FragColor = color;
}
`;

const compositeFragmentShader = `
uniform sampler2D tDiffuse;
uniform sampler2D tHalation;
uniform float uStrength;
uniform vec3 uHaloTint;
varying vec2 vUv;

void main() {
  vec4 baseColor = texture2D(tDiffuse, vUv);
  vec4 haloColor = texture2D(tHalation, vUv);
  
  // Halation produces an orange/red glow
  vec3 haloTint = uHaloTint * haloColor.r;
  
  // HDR-safe screen blend mode so super-bright linear values don't invert
  vec3 clampedBase = clamp(baseColor.rgb, 0.0, 1.0);
  vec3 finalColor = baseColor.rgb + haloTint * uStrength * (1.0 - clampedBase);
  
  gl_FragColor = vec4(finalColor, baseColor.a);
}
`;

export class HalationPass extends RenderPass {
  private brightMaterial: THREE.ShaderMaterial;
  private blurMaterial: THREE.ShaderMaterial;
  private compositeMaterial: THREE.ShaderMaterial;
  
  private renderTargetBright: THREE.WebGLRenderTarget;
  private renderTargetBlurH: THREE.WebGLRenderTarget;
  private renderTargetBlurV: THREE.WebGLRenderTarget;

  private strength: number = 0.0;
  private radius: number = 1.0;
  private span = new THREE.Vector2(1, 1);

  constructor() {
    super();

    this.brightMaterial = new THREE.ShaderMaterial({
      vertexShader: brightPassVertexShader,
      fragmentShader: brightPassFragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        uThreshold: { value: 0.7 }
      }
    });

    this.blurMaterial = new THREE.ShaderMaterial({
      vertexShader: blurVertexShader,
      fragmentShader: blurFragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2(1, 0) },
        uResolution: { value: new THREE.Vector2(1, 1) }
      }
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      vertexShader: brightPassVertexShader,
      fragmentShader: compositeFragmentShader,
      uniforms: {
        tDiffuse: { value: null },
        tHalation: { value: null },
        uHaloTint: { value: new THREE.Vector3(1, 0.36, 0.08) },
        uStrength: { value: 0.0 }
      }
    });

    // Halation can be lower resolution than bloom because it's soft diffusion
    this.renderTargetBright = new THREE.WebGLRenderTarget(256, 256, PRO_RENDER_TARGET_OPTIONS);
    this.renderTargetBlurH = new THREE.WebGLRenderTarget(256, 256, PRO_RENDER_TARGET_OPTIONS);
    this.renderTargetBlurV = new THREE.WebGLRenderTarget(256, 256, PRO_RENDER_TARGET_OPTIONS);
  }

  public setup() {}

  public updateUniforms(settings: EditorSettings) {
    this.strength = settings.halation ?? 0.0;
    this.radius = settings.halationRadius ?? 1.0;
    this.enabled = this.strength > 0.0;
    
    this.brightMaterial.uniforms.uThreshold.value = settings.halationThreshold ?? 0.7;
    this.compositeMaterial.uniforms.uStrength.value = this.strength;
    const tint = settings.filmStock ? hexRgb(settings.filmStock.haloColor) : [1, 0.36, 0.08] as const;
    this.compositeMaterial.uniforms.uHaloTint.value.set(...tint);
  }

  override setViewOffset(fullWidth: number, fullHeight: number, _x: number, _y: number, width: number, height: number) {
    this.span.set(width / fullWidth, height / fullHeight);
  }

  override clearViewOffset() {
    this.span.set(1, 1);
  }

  public render(
    renderer: THREE.WebGLRenderer,
    readBuffer: THREE.WebGLRenderTarget | THREE.Texture,
    writeBuffer: THREE.WebGLRenderTarget | null
  ) {
    if (!this.enabled) {
      this.compositeMaterial.uniforms.tDiffuse.value = (readBuffer as THREE.WebGLRenderTarget).texture ?? readBuffer;
      this.compositeMaterial.uniforms.tHalation.value = null;
      this.compositeMaterial.uniforms.uStrength.value = 0.0;
      this.fsQuad.material = this.compositeMaterial;
      renderer.setRenderTarget(writeBuffer);
      this.fsQuad.render(renderer);
      return;
    }

    const inputTexture = (readBuffer as THREE.WebGLRenderTarget).texture ?? readBuffer;

    const dimensions = dimensionsFromRenderInput(readBuffer);
    const horizontal = glowAxis(this.effectSize.width, this.span.x, dimensions.width, this.radius);
    const vertical = glowAxis(this.effectSize.height, this.span.y, dimensions.height, this.radius);
    const { size: width } = horizontal;
    const { size: height } = vertical;

    if (this.renderTargetBright.width !== width || this.renderTargetBright.height !== height) {
      this.renderTargetBright.setSize(width, height);
      this.renderTargetBlurH.setSize(width, height);
      this.renderTargetBlurV.setSize(width, height);
      this.blurMaterial.uniforms.uResolution.value.set(width, height);
    }

    // 1. Extract Bright Areas (Red Channel)
    this.brightMaterial.uniforms.tDiffuse.value = inputTexture;
    this.fsQuad.material = this.brightMaterial;
    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    this.fsQuad.render(renderer);

    // 2. Horizontal Blur
    this.blurMaterial.uniforms.tDiffuse.value = this.renderTargetBright.texture;
    this.blurMaterial.uniforms.uDirection.value.set(horizontal.direction, 0.0);
    this.fsQuad.material = this.blurMaterial;
    renderer.setRenderTarget(this.renderTargetBlurH);
    renderer.clear();
    this.fsQuad.render(renderer);

    // 3. Vertical Blur
    this.blurMaterial.uniforms.tDiffuse.value = this.renderTargetBlurH.texture;
    this.blurMaterial.uniforms.uDirection.value.set(0.0, vertical.direction);
    this.fsQuad.material = this.blurMaterial;
    renderer.setRenderTarget(this.renderTargetBlurV);
    renderer.clear();
    this.fsQuad.render(renderer);

    // 4. Composite
    this.compositeMaterial.uniforms.tDiffuse.value = inputTexture;
    this.compositeMaterial.uniforms.tHalation.value = this.renderTargetBlurV.texture;
    this.fsQuad.material = this.compositeMaterial;
    renderer.setRenderTarget(writeBuffer);
    renderer.clear();
    this.fsQuad.render(renderer);
  }

  public dispose() {
    super.dispose();
    this.brightMaterial.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.renderTargetBright.dispose();
    this.renderTargetBlurH.dispose();
    this.renderTargetBlurV.dispose();
  }
}
