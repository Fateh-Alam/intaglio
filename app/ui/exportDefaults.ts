import { isExportFormat, type ExportFormat } from "../editor/pageTypes";
import type { OutputProfile } from "../editor/render/metalExport";
import { isDesktopApp } from "../lib/platform";
import { readPreference, writePreference } from "./storage";

export interface ExportDefaults {
  format: ExportFormat;
  scale: number;
  quality: number;
  profile: OutputProfile;
}

export const standardExport: ExportDefaults = {
  format: "image/jpeg", scale: 1, quality: 90, profile: "srgb",
};

export const exportScales = [0.5, 1, 2, 4] as const;
const key = "silvergrain:export-defaults:1";

export function supportsPngProfiles() {
  return isDesktopApp() && typeof navigator !== "undefined" && navigator.platform.startsWith("Mac");
}

function valid(value: unknown): value is ExportDefaults {
  if (!value || typeof value !== "object") return false;
  const { format, scale, quality, profile } = value as Partial<ExportDefaults>;
  return isExportFormat(format) && exportScales.some(size => scale === size)
    && typeof quality === "number" && Number.isInteger(quality) && quality >= 10 && quality <= 100
    && (profile === "srgb" || (format === "image/png" && (profile === "p3" || profile === "pq")));
}

// Null preserves the editor's existing carry-over behaviour until a default is chosen.
export function loadExportDefaults(): ExportDefaults | null {
  if (!isDesktopApp()) return null;
  const saved = readPreference<ExportDefaults | null>(key, null, valid);
  if (saved && !supportsPngProfiles()) return { ...saved, profile: "srgb" };
  return saved;
}

export function saveExportDefaults(next: ExportDefaults): boolean {
  if (!isDesktopApp() || !valid(next) || (next.profile !== "srgb" && !supportsPngProfiles())) return false;
  writePreference(key, next);
  const saved = loadExportDefaults();
  return saved?.format === next.format && saved.scale === next.scale
    && saved.profile === next.profile && saved.quality === next.quality;
}

export function clearExportDefaults(): boolean {
  if (!isDesktopApp()) return false;
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
