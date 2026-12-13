import * as THREE from "three";
import { dimensionsFromRenderInput, RenderPass, textureFromRenderInput, type RenderInput } from "../RenderPass";
import { PingPongTarget } from "../PingPongTarget";
import { glowAxis } from "../glowLayout";

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const blurFragmentShader = `
uniform sampler2D tDiffuse;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  vec4 color = texture2D(tDiffuse, vUv - 4.0 * uStep) * 0.016216;
  color += texture2D(tDiffuse, vUv - 3.0 * uStep) * 0.054054;
  color += texture2D(tDiffuse, vUv - 2.0 * uStep) * 0.1216216;
  color += texture2D(tDiffuse, vUv - uStep) * 0.1945945;
  color += texture2D(tDiffuse, vUv) * 0.227027;
  color += texture2D(tDiffuse, vUv + uStep) * 0.1945945;
  color += texture2D(tDiffuse, vUv + 2.0 * uStep) * 0.1216216;
  color += texture2D(tDiffuse, vUv + 3.0 * uStep) * 0.054054;
  color += texture2D(tDiffuse, vUv + 4.0 * uStep) * 0.016216;
  gl_FragColor = color;
}
`;

/** Bloom and halation differ only in the highlight selection and blend. */
export abstract class GlowPass extends RenderPass {
  private readonly targets = new PingPongTarget(1, 1);
  private readonly grid = new THREE.Vector4(1, 1, 0, 0);
  private readonly bright: THREE.ShaderMaterial;
  private readonly composite: THREE.ShaderMaterial;
  private readonly blur = new THREE.ShaderMaterial({
    vertexShader, fragmentShader: blurFragmentShader,
    uniforms: { tDiffuse: { value: null }, uStep: { value: new THREE.Vector2() } },
  });
  private tile?: { fullWidth: number; fullHeight: number; x: number; bottom: number };
  protected radius = 1;
  protected readonly strength = { value: 0 };
  protected readonly threshold = { value: 0 };
  protected readonly tint = new THREE.Vector3(1, 0.36, 0.08);

  protected constructor(extract: string, blend: string) {
    super();
    this.bright = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: extract,
      uniforms: { tDiffuse: { value: null }, uGrid: { value: this.grid }, uThreshold: this.threshold },
    });
    this.composite = new THREE.ShaderMaterial({
      vertexShader, fragmentShader: blend,
      uniforms: {
        tDiffuse: { value: null }, tGlow: { value: null }, uGrid: { value: this.grid },
        uStrength: this.strength, uHaloTint: { value: this.tint },
      },
    });
  }

  setup() {}

  override setViewOffset(fullWidth: number, fullHeight: number, x: number, y: number, _width: number, height: number) {
    this.tile = { fullWidth, fullHeight, x, bottom: fullHeight - y - height };
  }

  override clearViewOffset() { this.tile = undefined; }

  render(renderer: THREE.WebGLRenderer, input: RenderInput, output: THREE.WebGLRenderTarget | null) {
    const source = textureFromRenderInput(input);
    const { width, height } = dimensionsFromRenderInput(input);
    const x = glowAxis(this.effectSize.width, width, this.radius, this.tile?.fullWidth, this.tile?.x);
    const y = glowAxis(this.effectSize.height, height, this.radius, this.tile?.fullHeight, this.tile?.bottom);
    this.targets.setSize(x.size, y.size);
    this.grid.set(x.scale, y.scale, x.offset, y.offset);
    const { read: a, write: b } = this.targets;
    this.bright.uniforms.tDiffuse.value = source;
    this.draw(renderer, this.bright, a);

    // Always set the normalized step, including the first draw and reused
    // buffers whose dimensions happen to match a freshly allocated target.
    this.blur.uniforms.uStep.value.set(x.step, 0);
    this.blur.uniforms.tDiffuse.value = a.texture;
    this.draw(renderer, this.blur, b);
    this.blur.uniforms.uStep.value.set(0, y.step);
    this.blur.uniforms.tDiffuse.value = b.texture;
    this.draw(renderer, this.blur, a);

    this.composite.uniforms.tDiffuse.value = source;
    this.composite.uniforms.tGlow.value = a.texture;
    this.draw(renderer, this.composite, output);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    this.fsQuad.material = material;
    this.fsQuad.render(renderer);
  }

  override dispose() {
    this.targets.dispose();
    this.bright.dispose();
    this.blur.dispose();
    this.composite.dispose();
    super.dispose();
  }
}
