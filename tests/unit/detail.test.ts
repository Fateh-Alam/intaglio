import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, hydrateEditorSettings, serializeEditorSettings } from "../../app/editor/pageTypes";
import { detailPadding } from "../../app/editor/render/glowLayout";
import { plateRenderSettings } from "../../app/editor/render/plateParams";
import { createDefaultGradeGraph } from "../../app/lib/gradeGraph";
import { applyRecipe } from "../../app/lib/recipeEngine";

const detail = { structure: -0.4, sharpness: 0.3, noiseReduction: 0.65 };
const layer = { id: "local", name: "Sky", enabled: true, opacity: 0.65, maskIds: [], blendMode: "normal" as const, params: detail };

describe("local and global detail", () => {
  it("keeps mask values independent of the base and out of old neutral edits", () => {
    const base = { ...DEFAULT_SETTINGS, ...detail };
    expect(plateRenderSettings(base, {})).toMatchObject({ structure: 0, sharpness: 0, noiseReduction: 0 });
    expect(hydrateEditorSettings({ brightness: 1 }).noiseReduction).toBe(0);
    const saved = serializeEditorSettings({ ...base, noiseReduction: 0.1, adjustmentLayers: [layer] });
    const restored = hydrateEditorSettings(JSON.parse(JSON.stringify(saved)));
    expect(restored.noiseReduction).toBe(0.1);
    expect(restored.adjustmentLayers[0].params).toEqual(detail);
    expect(saved).not.toHaveProperty("focusPeaking");
  });

  it("sums full-photo reach for visible layers and honours grade bypass and overrides", () => {
    const settings = { ...DEFAULT_SETTINGS, ...detail, adjustmentLayers: [
      layer, { ...layer, id: "off", enabled: false }, { ...layer, id: "zero", opacity: 0 },
      { ...layer, id: "noise", params: { noiseReduction: 1 } },
    ] };
    expect(detailPadding(settings, 8000)).toBe(81);
    const graph = createDefaultGradeGraph();
    graph.nodes.find(node => node.kind === "sharpen")!.params = { structure: 0 };
    expect(detailPadding(settings, 8000, graph)).toBe(42);
    graph.nodes.find(node => node.kind === "plate-composite")!.enabled = false;
    expect(detailPadding(settings, 8000, graph)).toBe(1);
  });

  it("scales noise reduction with recipe strength", () => {
    const applied = applyRecipe(DEFAULT_SETTINGS, {
      id: "test", name: "Detail", description: "", tags: [], intensityDefault: 1,
      settings: { finishing: { noiseReduction: 0.8 } },
    }, 0.5);
    expect(applied.noiseReduction).toBeCloseTo(0.4);
  });
});
