import { afterEach, describe, expect, it, vi } from "vitest";
import { clearExportDefaults, exportScales, loadExportDefaults, saveExportDefaults, standardExport, type ExportDefaults } from "../../app/ui/exportDefaults";

const key = "silvergrain:export-defaults:1";

function mockDesktop() {
  const values = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => values.delete(key),
    setItem: (key: string, value: string) => values.set(key, value),
  };
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {}, localStorage });
  vi.stubGlobal("navigator", { platform: "MacIntel" });
  return { values, localStorage };
}

afterEach(() => vi.unstubAllGlobals());

describe("still photo export preferences", () => {
  it("leaves the web and unconfigured Mac carry-over behaviour alone", () => {
    expect(loadExportDefaults()).toBeNull();
    const { localStorage, values } = mockDesktop();
    expect(loadExportDefaults()).toBeNull();
    expect(standardExport).toEqual({ format: "image/jpeg", scale: 1, quality: 90, profile: "srgb" });
    values.set(key, JSON.stringify(standardExport));
    vi.stubGlobal("window", { localStorage });
    expect(loadExportDefaults()).toBeNull();
    expect(saveExportDefaults({ ...standardExport, quality: 75 })).toBe(false);
    expect(JSON.parse(values.get(key)!)).toEqual(standardExport);
  });

  it("round-trips the same formats and scales as Export Image", () => {
    mockDesktop();
    for (const scale of exportScales) {
      for (const format of ["image/jpeg", "image/webp", "image/png"] as const) {
        const defaults = { ...standardExport, format, quality: 83, scale };
        expect(saveExportDefaults(defaults)).toBe(true);
        expect(loadExportDefaults()).toEqual(defaults);
      }
    }
  });

  it("can return to carry-over without removing other local settings", () => {
    const { values } = mockDesktop();
    values.set("other", "saved");
    expect(saveExportDefaults(standardExport)).toBe(true);
    expect(clearExportDefaults()).toBe(true);
    expect(loadExportDefaults()).toBeNull();
    expect(values.get("other")).toBe("saved");
  });

  it("keeps extended colour profiles exclusive to PNG on Mac", () => {
    mockDesktop();
    for (const profile of ["p3", "pq"] as const) {
      const defaults: ExportDefaults = { format: "image/png", quality: 88, profile, scale: 2 };
      expect(saveExportDefaults(defaults)).toBe(true);
      expect(loadExportDefaults()).toEqual(defaults);
      expect(saveExportDefaults({ ...defaults, format: "image/jpeg" })).toBe(false);
    }
    vi.stubGlobal("navigator", { platform: "Win32" });
    expect(loadExportDefaults()?.profile).toBe("srgb");
    expect(saveExportDefaults({ ...standardExport, format: "image/png", profile: "p3" })).toBe(false);
  });

  it("ignores invalid or inaccessible preferences and reports storage failures", () => {
    const { values, localStorage } = mockDesktop();
    for (const patch of [
      { format: "image/tiff" }, { quality: 9 }, { quality: 101 }, { quality: 50.3 },
      { scale: 5 }, { scale: "2" }, { profile: "unknown" }, { profile: "p3" },
    ]) {
      values.set(key, JSON.stringify({ ...standardExport, ...patch }));
      expect(loadExportDefaults()).toBeNull();
    }
    values.set(key, "bad json");
    expect(loadExportDefaults()).toBeNull();
    localStorage.getItem = () => { throw new Error("denied"); };
    localStorage.setItem = () => { throw new Error("denied"); };
    expect(loadExportDefaults()).toBeNull();
    expect(saveExportDefaults(standardExport)).toBe(false);
  });
});
