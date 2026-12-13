import { expect, it } from "vitest";
import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";
import { glowAxis } from "../../app/editor/render/glowLayout";
import { BloomPass } from "../../app/editor/render/passes/BloomPass";
import { HalationPass } from "../../app/editor/render/passes/HalationPass";

for (const Pass of [BloomPass, HalationPass]) {
  it(`${Pass.name} samples at the actual blur dimensions on first use and reuse`, () => {
    const pass = new Pass();
    const input = new THREE.WebGLRenderTarget(2048, 2048);
    const samples: number[][] = [];
    const renderer = {
      setRenderTarget() {},
      clear() {},
      render(mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>) {
        const step = mesh.material.uniforms.uStep;
        if (step) samples.push(step.value.toArray());
      },
    } as unknown as THREE.WebGLRenderer;

    try {
      pass.updateUniforms({ ...DEFAULT_SETTINGS, bloom: 0.45, halation: 0.45, bloomRadius: 1, halationRadius: 1 });
      // Firebird exported at 2x. A full interior tile maps to a 256 × 256 grid.
      // The two blur draws must each advance two texels on their own axis.
      pass.setEffectSize(2000, 2500);
      for (const [width, height] of [[2048, 2048], [2048, 2048], [1600, 896], [2048, 2048]]) {
        input.setSize(width, height);
        pass.setViewOffset(4000, 5000, 1536, 1536, width, height);
        pass.render(renderer, input, null);
        expect(samples.splice(0)).toEqual([[16 / width, 0], [0, 16 / height]]);
      }
      pass.clearViewOffset();
      pass.render(renderer, input, null);
      expect(samples).toEqual([[2 / 500, 0], [0, 2 / 625]]);
    } finally {
      input.dispose();
      pass.dispose();
    }
  });
}

it("anchors fractional tile boundaries to the full photograph's blur grid", () => {
  const full = 4001;
  const axis = glowAxis(2000, 2048, 1.55, full, 1411);
  const first = Math.floor(1411 * 500 / full);
  const last = Math.ceil((1411 + 2048) * 500 / full);
  expect(axis.size).toBe(last - first);
  for (const uv of [0, 0.5, 1]) {
    expect(first + (uv * axis.scale + axis.offset) * axis.size).toBeCloseTo((1411 + uv * 2048) * 500 / full, 9);
  }
  expect(axis.step * axis.size).toBeCloseTo(3.1, 9);
});
