import { gradeNodeSettings } from "./gradeNodeSettings";
import type { GradeGraph } from "../../types/document";
import type { EditorSettings } from "../../types/editor";

type Size = { width: number; height: number };

/**
 * Place this tile on the same grid as a render of the entire photograph.
 * The last tile can be narrower and a cropped or scaled grid can have
 * fractional edges. Rounding the tile's length alone shifts the blur taps.
 */
export function glowAxis(reference: number, working: number, radius: number, full = working, origin = 0) {
  const taps = Math.max(1, Math.floor(reference / 4));
  const grid = Math.min(full, taps);
  const first = Math.floor(origin * grid / full);
  const end = Math.ceil((origin + working) * grid / full);
  const size = Math.max(1, end - first);
  return {
    size,
    scale: working * grid / (full * size),
    offset: (origin * grid - first * full) / (full * size),
    step: 2 * radius * grid / (taps * size),
  };
}

/** Consecutive nodes can sample each other's results, so their radii add. */
export function glowPadding(settings: EditorSettings, graph?: GradeGraph, reference?: Size, output = reference) {
  const reach = (kind: "halation" | "bloom", values: EditorSettings) => {
    if (!(values[kind] > 0)) return 0;
    const radius = Math.abs(values[kind === "bloom" ? "bloomRadius" : "halationRadius"]);
    // Outermost tap plus filtering at both grid conversions.
    if (!reference || !output) return 32 * radius + 8;
    const axis = (pixels: number, rendered: number) => {
      const taps = Math.max(1, Math.floor(pixels / 4));
      return 8 * radius * rendered / taps + 2 * rendered / Math.min(taps, rendered);
    };
    return Math.max(axis(reference.width, output.width), axis(reference.height, output.height));
  };
  if (!graph) return Math.ceil(reach("halation", settings) + reach("bloom", settings));
  return Math.ceil(graph.nodes.reduce((sum, node) => {
    if (!node.enabled || !node.opacity || (node.kind !== "halation" && node.kind !== "bloom")) return sum;
    return sum + reach(node.kind, gradeNodeSettings(settings, node));
  }, 0));
}

/** Optical offsets are fractions of the entire output, even for a narrow tile. */
export function opticalPadding(settings: EditorSettings, width: number, height: number, graph?: GradeGraph) {
  const count = graph ? graph.nodes.filter(n => n.kind === "optical" && n.enabled && n.opacity > 0).length : 1;
  const extent = Math.max(
    Math.abs(settings.aberration || 0) * Math.max(width, height),
    settings.anamorphicStreaks > 0 ? width * 0.1 : 0,
    settings.godLightStrength > 0 ? Math.max(1, Math.min(width, height) / 480) : 0,
  );
  return count * Math.ceil(extent);
}

// A stack can have several consecutive detail passes. A tile needs the
// sum of their reaches, even if a saved graph repeats the plate stack.
export function detailPadding(settings: EditorSettings, edge: number, graph?: GradeGraph) {
  const reach = (values: Partial<EditorSettings>) => {
    if (Math.abs(values.structure ?? 0) > 0.001) return Math.max(1, Math.ceil(edge * 0.005));
    return Math.abs(values.sharpness ?? 0) > 0.001 || (values.noiseReduction ?? 0) > 0.001 ? 1 : 0;
  };
  const local = settings.adjustmentLayers.reduce((sum, layer) =>
    sum + (layer.enabled === false || layer.opacity === 0 ? 0 : reach(layer.params)), 0);
  if (!graph) return local + reach(settings);
  return graph.nodes.reduce((sum, node) => {
    if (!node.enabled || !node.opacity) return sum;
    if (node.kind === "plate-composite") return sum + local;
    if (node.kind === "sharpen") return sum + reach(gradeNodeSettings(settings, node));
    return sum;
  }, 0);
}
