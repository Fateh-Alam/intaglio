import type { EditorSettings } from "../../types/editor";

export type Look = "clean" | "amber" | "silver";

// Develop stores exposure directly in stops. Use the same editable adjustments
// when the photographer takes this frame into the editor.
export function negativeSettings(ev: number, look: Look): Partial<EditorSettings> {
  if (look === "amber") return {
    brightness: ev, contrast: 0.16, highlights: -0.22, shadows: 0.1, blacks: -0.13,
    protectHighlights: true, temperature: 0.56, vibrance: 0.18,
    colorGrading: {
      shadows: { h: 207 / 360, s: 0.13, l: 0 },
      midtones: { h: 54 / 360, s: 0.18, l: 0 },
      highlights: { h: 79 / 360, s: 0.38, l: 0 },
      balance: 0.08,
    },
    halation: 0.34, halationThreshold: 0.72, halationRadius: 1.55,
    grain: 0.007, vignette: 0.24,
  };
  if (look === "silver") return {
    brightness: ev, saturation: -1, contrast: 0.31, highlights: -0.18, shadows: 0.23,
    blacks: -0.18, whites: 0.12, protectHighlights: true,
    structure: 0.22, grain: 0.012, vignette: 0.18,
  };
  return { brightness: ev };
}

// Use one grade on both sides of the final turn and in the editable copy.
export const posterGrade = { ...negativeSettings(.65, "amber"), brightness: .65 };
