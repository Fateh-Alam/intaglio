import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";
import { glowAxis, glowPadding, opticalPadding } from "../../app/editor/render/glowLayout";
import { createDefaultGradeGraph } from "../../app/lib/gradeGraph";

describe("Document space sampling", () => {
  it("keeps Firebird's 2× glow stable on the first 2048 px tile and on fractional edge cells", () => {
    const middle = glowAxis(2000, 2048, 1.55, 4000, 1700);
    expect(middle.size).toBe(257);
    expect(middle.step * middle.size).toBeCloseTo(3.1);
    const aligned = glowAxis(2000, 2048, 1.55, 4000, 1696);
    expect(aligned.size).toBe(256);
    expect(aligned.step).toBeCloseTo(3.1 / 256);
    expect(aligned.offset).toBe(0);
    for (const [reference, full, origin, count] of [
      [2000, 4000, 1700, 2048], [2500, 5000, 1252, 2048], [401, 653, 152, 217],
      [277, 451, 315, 136], [2500, 423, 37, 143], [7, 22, 3, 17],
    ]) {
      const grid = Math.min(full, Math.max(1, Math.floor(reference / 4)));
      const first = Math.floor(origin * grid / full);
      const tile = glowAxis(reference, count, 1.23, full, origin);
      for (const x of [0.5, count / 2, count - 0.5]) {
        const gridX = first + (x / count * tile.scale + tile.offset) * tile.size;
        expect(gridX).toBeCloseTo((origin + x) / full * grid, 8);
      }
    }
  });

  it("accounts for repeated, overridden and bypassed nodes in the overlap", () => {
    const graph = createDefaultGradeGraph();
    const settings = { ...DEFAULT_SETTINGS, halation: 0.4, halationRadius: 1.55, anamorphicStreaks: 0.6 };
    expect(glowPadding(settings, graph, { width: 2000, height: 2500 }, { width: 4000, height: 5000 })).toBe(116);
    const halo = graph.nodes.find(n => n.kind === "halation")!;
    graph.nodes.push({ ...halo, kind: "halation", id: "extra", params: { halation: 0.3 } });
    expect(glowPadding(settings, graph)).toBe(116);
    halo.params = { halation: 0 };
    expect(glowPadding(settings, graph)).toBe(58);
    expect(opticalPadding(settings, 4000, 5000, graph)).toBe(400);
    graph.nodes.find(n => n.kind === "optical")!.enabled = false;
    expect(opticalPadding(settings, 4000, 5000, graph)).toBe(0);
  });
});
