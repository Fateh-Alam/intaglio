import type { GradeGraph } from "../../types/document";
import type { EditorSettings } from "../../types/editor";

/** Stored units and steps match Develop. Display scales match the editable values. */
export const PROOF_PARAMETERS = {
  brightness: {
    name: "Exposure", range: { min: -5, max: 5 }, scale: 1, stage: "develop",
    steps: [-0.15, -0.05, 0, 0.05, 0.15],
  },
  contrast: {
    name: "Contrast", range: { min: -1, max: 1 }, scale: 100, stage: "develop",
    steps: [-0.3, -0.15, 0, 0.15, 0.3],
  },
  temperature: {
    name: "Temperature", range: { min: -4, max: 2.4 }, scale: 100, stage: "develop",
    steps: [-0.2, -0.1, 0, 0.1, 0.2],
  },
  grain: {
    name: "Grain", range: { min: 0, max: 0.5 }, scale: 200, stage: "optical",
    steps: [0, 0.1, 0.2, 0.3, 0.4],
  },
  halation: {
    name: "Halation", range: { min: 0, max: 2 }, scale: 50, stage: "halation",
    steps: [0, 0.15, 0.3, 0.45, 0.6],
  },
} as const;

export type ProofKey = keyof typeof PROOF_PARAMETERS;

export function proofLabel(key: ProofKey, value: number) {
  const { scale, range } = PROOF_PARAMETERS[key];
  const shown = Number((value * scale).toFixed(2));
  const sign = shown > 0 && range.min < 0 ? "+" : "";
  return sign + (key === "brightness" ? shown.toFixed(2) : String(shown));
}

/** Give Current priority at the stops and keep the original, unrounded setting. */
export function proofCandidates(key: ProofKey, current: number) {
  const { range: { min, max }, steps } = PROOF_PARAMETERS[key];
  if (!Number.isFinite(current) || current < min || current > max) return [];
  const values = new Map([[proofLabel(key, current), current]]);
  for (const step of steps) {
    if (step === 0) continue;
    const target = Math.max(min, Math.min(max, Number((current + step).toFixed(12))));
    const label = proofLabel(key, target);
    if (!values.has(label)) values.set(label, target);
  }
  return [...values].map(([label, value]) => ({ label, value, current: value === current }))
    .sort((a, b) => a.value - b.value);
}

export function proofStageIssue(key: ProofKey, settings: EditorSettings, graph: GradeGraph) {
  const { stage, name } = PROOF_PARAMETERS[key];
  const active = graph.nodes.filter(node => node.kind === stage && node.enabled && node.opacity > 0);
  if (!active.length) return `Enable the ${stage} layer in Grade to compare ${name}.`;
  if (active.every(node => Object.hasOwn(node.params, key))) {
    return `A Grade layer overrides ${name}. Clear the override to compare proofs.`;
  }
  const { min, max } = PROOF_PARAMETERS[key].range;
  const value = settings[key];
  if (!Number.isFinite(value) || value < min || value > max) {
    return `Adjust ${name} within the slider range before comparing proofs.`;
  }
  return null;
}
