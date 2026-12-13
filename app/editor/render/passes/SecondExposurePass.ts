import * as THREE from "three";
import type { EditorSettings } from "../../../types/editor";
import { exposureMode } from "../../studio/model";
import { exposureTexture } from "../../studio/exposureAsset";
import { dimensionsFromRenderInput, RenderPass, textureFromRenderInput, type RenderInput } from "../RenderPass";
import { fullScreenVertex } from "../creative/shader";
import { StudioMask, studioPlate } from "./StudioMask";

export class SecondExposurePass extends RenderPass {
  private settings!: EditorSettings;
  private live = false;
  private readonly mask = new StudioMask();
  private readonly buffer = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly program = new THREE.ShaderMaterial({
    vertexShader: fullScreenVertex,
    fragmentShader: `
      uniform sampler2D basePhoto, secondPhoto;
      uniform vec2 offset, aspects;
      uniform float scale, angle, opacity, lumaThreshold, feather;
      uniform int blend;
      varying vec2 vUv;
      void main() {
        vec4 base = texture2D(basePhoto, vUv);
        vec2 delta = (vUv - 0.5 - offset) * vec2(aspects.x, 1.);
        float c = cos(angle), s = sin(angle);
        delta = mat2(c, s, -s, c) * delta;
        vec2 uv = 0.5 + delta / vec2(aspects.y, 1.) / (scale * max(1., aspects.x / aspects.y));
        if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) {
          gl_FragColor = base;
          return;
        }
        vec4 exposure = texture2D(secondPhoto, uv);
        vec3 composite = exposure.rgb;
        if (blend == 1) composite = 1. - (1. - base.rgb) * (1. - exposure.rgb);
        if (blend == 2) composite = base.rgb * exposure.rgb;
        if (blend == 3) composite = max(base.rgb, exposure.rgb);
        if (blend == 4) composite = min(base.rgb, exposure.rgb);
        if (blend == 5) composite = mix(2. * base.rgb * exposure.rgb,
          1. - 2. * (1. - base.rgb) * (1. - exposure.rgb), step(vec3(0.5), base.rgb));
        if (blend == 6) composite = abs(base.rgb - exposure.rgb);
        if (blend == 7) composite = min(base.rgb + exposure.rgb, vec3(1.));
        if (blend == 8) composite = base.rgb + exposure.rgb - 2. * base.rgb * exposure.rgb;
        float coverage = lumaThreshold < 0. ? 1. : smoothstep(
          lumaThreshold - feather * .5, lumaThreshold + feather * .5, dot(base.rgb, vec3(.2126, .7152, .0722)));
        gl_FragColor = vec4(mix(base.rgb, composite, opacity * coverage * exposure.a), base.a);
      }
    `,
    uniforms: {
      basePhoto: { value: null }, secondPhoto: { value: null },
      offset: { value: new THREE.Vector2() }, aspects: { value: new THREE.Vector2() },
      scale: { value: 1 }, angle: { value: 0 }, opacity: { value: 1 }, blend: { value: 0 },
      lumaThreshold: { value: -1 }, feather: { value: 0.2 },
    },
    depthTest: false,
    depthWrite: false,
  });

  setup() { this.fsQuad.material = this.program; }
  override setLiveBrush(live: boolean) { this.live = live; }

  updateUniforms(settings: EditorSettings) {
    this.settings = settings;
    const exposure = settings.secondExposure;
    const texture = exposure && exposureTexture(exposure.assetId);
    this.enabled = Boolean(texture && exposure.opacity > 0 && (!exposure.maskPlateId || studioPlate(settings, exposure.maskPlateId)));
    if (!texture || !exposure) return;
    const { uniforms: u } = this.program;
    u.secondPhoto.value = texture;
    u.offset.value.set(exposure.x, -exposure.y);
    u.scale.value = exposure.scale;
    u.angle.value = THREE.MathUtils.degToRad(exposure.angle);
    u.opacity.value = exposure.opacity;
    u.blend.value = exposureMode(exposure.blend);
    u.lumaThreshold.value = exposure.luminance ?? -1;
    u.feather.value = exposure.feather;
  }

  render(renderer: THREE.WebGLRenderer, base: RenderInput, output: THREE.WebGLRenderTarget | null) {
    const { width, height } = dimensionsFromRenderInput(base);
    const { uniforms: u } = this.program;
    const image = (u.secondPhoto.value as THREE.Texture).image as HTMLImageElement;
    u.basePhoto.value = textureFromRenderInput(base);
    u.aspects.value.set(width / height, image.naturalWidth / image.naturalHeight);
    const id = this.settings.secondExposure?.maskPlateId;
    const mask = id ? studioPlate(this.settings, id) : undefined;
    if (mask) this.buffer.setSize(width, height);
    renderer.setRenderTarget(mask ? this.buffer : output);
    this.fsQuad.render(renderer);
    if (mask) this.mask.blend(renderer, this.settings, mask, this.buffer, base, output, this.live);
  }

  override dispose() {
    super.dispose();
    this.mask.dispose();
    this.buffer.dispose();
    this.program.dispose();
  }
}
