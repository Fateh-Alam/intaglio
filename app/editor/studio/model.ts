import type { EditorSettings } from "../../types/editor";

// Order is shared with fs_second and the native blend selector.
export const EXPOSURE_BLENDS = [
  "normal", "screen", "multiply", "lighten", "darken", "overlay", "difference", "add", "exclusion",
] as const;
export const exposureMode = (blend: SecondExposure["blend"]) => Math.max(0, EXPOSURE_BLENDS.indexOf(blend));

export interface SecondExposure {
  assetId: string;
  name: string;
  x: number;
  y: number;
  scale: number;
  angle: number;
  opacity: number;
  blend: (typeof EXPOSURE_BLENDS)[number];
  maskPlateId: string | null;
  luminance: number | null;
  feather: number;
}

export interface FilmStock {
  name: string;
  shadowGrain: number;
  highlightGrain: number;
  haloColor: string;
  exposureShift: number;
}

export const DEFAULT_STOCK: FilmStock = {
  name: "Untitled Stock",
  shadowGrain: 0.7,
  highlightGrain: 0.16,
  haloColor: "#ff6024",
  exposureShift: 0,
};

const clamp = (value: unknown, fallback: number, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function normalizeStock(value: Partial<FilmStock> | null | undefined): FilmStock | null {
  if (!value || typeof value !== "object") return null;
  return {
    name: typeof value.name === "string" ? value.name.slice(0, 64) : DEFAULT_STOCK.name,
    shadowGrain: clamp(value.shadowGrain, DEFAULT_STOCK.shadowGrain, 0, 1),
    highlightGrain: clamp(value.highlightGrain, DEFAULT_STOCK.highlightGrain, 0, 1),
    haloColor: typeof value.haloColor === "string" && /^#[0-9a-f]{6}$/i.test(value.haloColor) ? value.haloColor : DEFAULT_STOCK.haloColor,
    exposureShift: clamp(value.exposureShift, 0, -1, 1),
  };
}

export function normalizeExposure(value: Partial<SecondExposure> | null | undefined): SecondExposure | null {
  if (!value || typeof value.assetId !== "string" || !/^exposure-[0-9a-f]{32}$/.test(value.assetId)) return null;
  return {
    assetId: value.assetId,
    name: typeof value.name === "string" ? value.name.slice(0, 160) : "Second exposure",
    x: clamp(value.x, 0, -1, 1),
    y: clamp(value.y, 0, -1, 1),
    scale: clamp(value.scale, 1, 0.25, 4),
    angle: clamp(value.angle, 0, -180, 180),
    opacity: clamp(value.opacity, 0.6, 0, 1),
    blend: value.blend && EXPOSURE_BLENDS.includes(value.blend) ? value.blend : "normal",
    maskPlateId: typeof value.maskPlateId === "string" ? value.maskPlateId.slice(0, 128) : null,
    luminance: typeof value.luminance === "number" ? clamp(value.luminance, 0.5, 0, 1) : null,
    feather: clamp(value.feather, 0.2, 0.01, 1),
  };
}

export function usesStudioRenderer(settings: EditorSettings): boolean {
  return Boolean(settings.secondExposure || settings.filmStock || settings.creativeEffects.some(
    (layer) => layer.enabled && layer.opacity > 0 && layer.maskPlateId,
  ));
}
