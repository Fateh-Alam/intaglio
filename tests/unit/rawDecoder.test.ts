import { describe, expect, it } from "vitest";
import { DEFAULT_RAW_DEVELOP_STATE } from "../../app/types/document";
import { cameraDate, classifyRawDecodeError, isRawFile, libRawOrientation, mapRawDevelopSettings, RawDecodeError } from "../../app/lib/rawDecoder";

describe("RAW adapter contract", () => {
  it("recognizes only the declared still RAW families", () => {
    for (const name of ["fixture.dng", "fixture.CR2", "fixture.cr3", "fixture.nef", "fixture.arw", "fixture.raf", "fixture.orf", "fixture.rw2"]) {
      expect(isRawFile({ name, type: "" }), name).toBe(true);
    }
    expect(isRawFile({ name: "clip.mov", type: "video/quicktime" })).toBe(false);
    expect(isRawFile({ name: "legacy.ormond", type: "application/json" })).toBe(false);
  });

  it("maps custom WB, exposure, quality, levels, and highlight recovery deterministically", () => {
    const mapped = mapRawDevelopSettings({ ...DEFAULT_RAW_DEVELOP_STATE, whiteBalance: "custom", temperature: 5200, exposureCompensation: 1.5, demosaicQuality: "quality", highlightMode: "reconstruct", blackLevel: 128, whiteLevel: 15000 });
    expect(mapped).toMatchObject({ outputBps: 16, outputColor: 1, useCameraWb: false, expCorrec: true, expShift: 2 ** 1.5, expPreser: 1, highlight: 5, userQual: 11, userBlack: 128, userSat: 15000, gamm: [1, 1] });
    expect(mapped.userMul).toEqual([0.8, 1, 1.25, 1]);
  });

  it("calibrates custom balance from the sensor matrix and retains existing LibRaw projects", () => {
    const state = { ...DEFAULT_RAW_DEVELOP_STATE, whiteBalance: "custom" as const };
    // Nikon D3S profile from the public rawpy fixture, rounded to 4 decimals.
    const matrix = [[0.8828, -0.2406, -0.0694], [-0.4874, 1.2603, 0.2541], [-0.066, 0.1509, 0.7587], [0, 0, 0]];
    const gains = (temperature: number, tint = 0) =>
      mapRawDevelopSettings({ ...state, temperature, tint }, matrix).userMul!;
    const daylight = gains(6500);
    expect(daylight[0]).toBeCloseTo(1.912, 2);
    expect(daylight[1]).toBeCloseTo(0.931, 2);
    expect(daylight[2]).toBeCloseTo(1.094, 2);
    expect(daylight[1]).toEqual(daylight[3]);
    expect(gains(4200)[0]).toBeLessThan(daylight[0]);
    expect(gains(4200)[2]).toBeGreaterThan(daylight[2]);
    expect(gains(6500, 5)[1]).toBeLessThan(daylight[1]);
    expect(mapRawDevelopSettings(DEFAULT_RAW_DEVELOP_STATE, matrix).userMul).toBeNull();
    const decoder = { name: "libraw" as const, version: "libraw-wasm-1.6.0", cameraSupported: true };
    expect(mapRawDevelopSettings({ ...state, decoder }, matrix).userMul).toEqual([1, 1, 1, 1]);
    expect(mapRawDevelopSettings(state, matrix.map(() => [0, 0, 0])).userMul).toEqual([1, 1, 1, 1]);
  });

  it("omits unspecified sensor overrides in new files but preserves saved LibRaw interpretation", () => {
    const defaults = mapRawDevelopSettings(DEFAULT_RAW_DEVELOP_STATE);
    expect(defaults).not.toHaveProperty("userBlack");
    expect(defaults).not.toHaveProperty("userSat");
    const manual = mapRawDevelopSettings({ ...DEFAULT_RAW_DEVELOP_STATE, blackLevel: 0 });
    expect(manual).toHaveProperty("userBlack", 0);
    expect(manual).not.toHaveProperty("userSat");
    const legacy = mapRawDevelopSettings({
      ...DEFAULT_RAW_DEVELOP_STATE,
      decoder: { name: "libraw", version: "libraw-wasm-1.6.0", cameraSupported: true },
    });
    expect(legacy).toHaveProperty("userBlack", undefined);
    expect(legacy).toHaveProperty("userSat", undefined);
  });

  it("uses EXIF orientations and preserves the camera clock without imposing a timezone", () => {
    expect([0, 3, 5, 6, -1].map(libRawOrientation)).toEqual([1, 3, 8, 6, 1]);
    expect(cameraDate(new Date(2012, 2, 4, 17, 20, 59))).toBe("2012:03:04 17:20:59");
    expect(cameraDate(new Date(NaN))).toBeNull();
    expect(cameraDate(new Date(0))).toBeNull();
  });

  it("returns actionable and stable cancellation, memory, unsupported, and corrupt errors", () => {
    expect(classifyRawDecodeError(new Error("anything"), true).code).toBe("cancelled");
    expect(classifyRawDecodeError(new Error("abort(OOM)")).code).toBe("memory");
    expect(classifyRawDecodeError(new Error("unsupported format")).code).toBe("unsupported");
    expect(classifyRawDecodeError(new Error("truncated bytes")).code).toBe("corrupt");
    const existing = new RawDecodeError("unsupported", "fixture");
    expect(classifyRawDecodeError(existing)).toBe(existing);
  });
});
