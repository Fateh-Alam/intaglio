import type * as THREE from "three";
import type { EditorSettings } from "../../../types/editor";
import { MaskBlendPass } from "./MaskBlendPass";
import { dimensionsFromRenderInput, type RenderInput } from "../RenderPass";

export function studioPlate(settings: EditorSettings, id: string) {
  const plate = settings.adjustmentLayers.find((item) => item.id === id);
  return plate?.maskIds.some((part) => settings.masks.some((mask) => mask.id === part)) ? plate : undefined;
}

/** Reuse the adjustment plate coverage for a creative layer after the display transform. */
export class StudioMask {
  private readonly mask = new MaskBlendPass();

  blend(renderer: THREE.WebGLRenderer, settings: EditorSettings, plate: NonNullable<ReturnType<typeof studioPlate>>,
    rendered: RenderInput, base: RenderInput, output: THREE.WebGLRenderTarget | null, live: boolean) {
    const { width, height } = dimensionsFromRenderInput(base);
    const { crop, masks } = settings;
    this.mask.pruneBrushes(masks);
    this.mask.updateForPlate(plate, masks, width / Math.max(1, height) * crop.height / crop.width, crop, live);
    this.mask.renderBlend(renderer, rendered, base, output);
  }

  dispose() { this.mask.dispose(); }
}
