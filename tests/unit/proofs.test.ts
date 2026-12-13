import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TEXT_OVERLAY } from "../../app/components/CinematicTextOverlay";
import { DEFAULT_SETTINGS, DEFAULT_WATERMARK } from "../../app/editor/pageTypes";
import { createDefaultGradeGraph } from "../../app/lib/gradeGraph";
import { DEFAULT_RAW_DEVELOP_STATE } from "../../app/types/document";
import { PROOF_PARAMETERS, proofCandidates, type ProofKey } from "../../app/editor/components/proofParameters";
import { createProofRequest, renderProofs, type ProofSource } from "../../app/editor/components/proofRenderer";

const gpu = vi.hoisted(() => ({
  load: vi.fn(), render: vi.fn(), disposeTexture: vi.fn(), disposeEngine: vi.fn(),
}));
vi.mock("../../app/editor/render/sourceTexture", () => ({ loadRenderSource: gpu.load }));
vi.mock("../../app/editor/render/ExportEngine", () => ({
  ExportEngine: class { exportImage = gpu.render; dispose = gpu.disposeEngine; },
}));

function photo(): ProofSource {
  return {
    imageSrc: "blob:photo", rawSource: null, rawDevelop: DEFAULT_RAW_DEVELOP_STATE, rawProgress: null,
    settings: { ...DEFAULT_SETTINGS }, gradeGraph: createDefaultGradeGraph(),
    textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK,
  };
}

describe("proof choices", () => {
  it("shows absolute exposures and keeps the exact original setting", () => {
    expect(proofCandidates("brightness", 0.35).map(c => c.label)).toEqual(["+0.20", "+0.30", "+0.35", "+0.40", "+0.50"]);
    expect(proofCandidates("brightness", 0.05)[1].label).toBe("0.00");
    const original = 0.345678912345;
    expect(proofCandidates("brightness", original).find(c => c.current)?.value).toBe(original);
  });

  it("keeps one-way Grain and Halation steps and displays Develop units", () => {
    expect(proofCandidates("grain", 0.35).map(c => c.label)).toEqual(["70", "90", "100"]);
    expect(proofCandidates("halation", 0).map(c => c.label)).toEqual(["0", "7.5", "15", "22.5", "30"]);
    expect(proofCandidates("halation", 2)).toEqual([{ label: "100", value: 2, current: true }]);
    expect(proofCandidates("contrast", -0.9).map(c => c.label)).toEqual(["-100", "-90", "-75", "-60"]);
    expect(proofCandidates("temperature", 0.9).map(c => c.label)).toEqual(["+70", "+80", "+90", "+100", "+110"]);
    expect(proofCandidates("temperature", 2.3).map(c => c.label)).toEqual(["+210", "+220", "+230", "+240"]);
    expect(proofCandidates("temperature", -4).map(c => c.label)).toEqual(["-400", "-390", "-380"]);
  });

  it("collapses duplicate stops, including near-identical labels after a fine drag", () => {
    for (const key of Object.keys(PROOF_PARAMETERS) as ProofKey[]) {
      const { min, max } = PROOF_PARAMETERS[key].range;
      for (const value of [min, min + 1e-8, max - 1e-8, max]) {
        const choices = proofCandidates(key, value);
        expect(choices.filter(c => c.current).map(c => c.value)).toEqual([value]);
        expect(choices.every(c => c.value >= min && c.value <= max)).toBe(true);
        expect(new Set(choices.map(c => c.label)).size).toBe(choices.length);
      }
    }
  });

  it("identifies unavailable data, bypasses, overrides and unsupported grain detail", () => {
    const source = photo();
    source.gradeGraph.nodes.find(node => node.kind === "develop")!.params = { brightness: 1 };
    expect(createProofRequest(source, "brightness").issue).toMatch(/overrides/);
    expect(createProofRequest(source, "temperature").issue).toBeNull();
    source.gradeGraph.nodes.find(node => node.kind === "halation")!.opacity = 0;
    expect(createProofRequest(source, "halation").issue).toMatch(/Enable/);
    source.watermark = { ...source.watermark, enabled: true, text: "Signature" };
    expect(createProofRequest(source, "grain").issue).toMatch(/overlays/);
    source.rawDevelop = { ...source.rawDevelop, enabled: true };
    expect(createProofRequest(source, "contrast").issue).toMatch(/developed RAW/);
    source.settings.temperature = 999;
    expect(createProofRequest(photo(), "temperature").issue).toBeNull();
    expect(createProofRequest({ ...photo(), settings: source.settings }, "temperature").issue).toMatch(/slider range/);
  });
});

describe("explicit proof requests", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    gpu.load.mockResolvedValue({ image: { width: 2000, height: 2500 }, dispose: gpu.disposeTexture });
    gpu.render.mockResolvedValue(new Blob());
    vi.spyOn(URL, "createObjectURL");
    vi.spyOn(URL, "revokeObjectURL");
  });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("uses one developed source, the cropped aspect, grade and overlays, with Current rendered first", async () => {
    const source = photo();
    source.rawSource = { width: 2000, height: 2500, pixels: new Uint16Array(3) };
    source.settings.crop = { x: 0, y: 0, width: 0.5, height: 1 };
    const request = createProofRequest(source, "brightness");
    const frame = vi.fn();
    const close = renderProofs(request, frame, vi.fn());
    await vi.runAllTimersAsync();
    expect(gpu.load).toHaveBeenCalledExactlyOnceWith(source.imageSrc, source.rawSource);
    expect(gpu.render).toHaveBeenCalledTimes(5);
    expect(gpu.render.mock.calls[0][1]).toBe(source.settings);
    expect(gpu.render.mock.calls[0][2]).toMatchObject({
      width: 240, height: 600, gradeGraph: source.gradeGraph,
      overlays: { text: source.textOverlay, watermark: source.watermark },
    });
    expect(frame.mock.calls.map(([i]) => i)).toEqual([2, 1, 3, 0, 4]);
    expect(gpu.disposeTexture).toHaveBeenCalledOnce();
    expect(gpu.disposeEngine).toHaveBeenCalledOnce();
    close?.();
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(5);
  });

  it("samples Grain at native scale in document coordinates", async () => {
    const close = renderProofs(createProofRequest(photo(), "grain"), vi.fn(), vi.fn());
    await vi.runAllTimersAsync();
    expect(gpu.render.mock.calls[0][2].tileInfo).toEqual({
      fullWidth: 2000, fullHeight: 2500, tileWidth: 512, tileHeight: 512, offsetX: 744, offsetY: 994,
    });
    close?.();
  });

  it("does not launch a cancelled or unavailable request", async () => {
    renderProofs(createProofRequest(photo(), "brightness"), vi.fn(), vi.fn())?.();
    renderProofs(createProofRequest({ ...photo(), imageSrc: null }, "brightness"), vi.fn(), vi.fn());
    await vi.runAllTimersAsync();
    expect(gpu.load).not.toHaveBeenCalled();
  });

  it("drops a late render and releases handles after cancellation", async () => {
    let resolve!: (blob: Blob) => void;
    gpu.render.mockReturnValueOnce(new Promise<Blob>(done => { resolve = done; }));
    const frame = vi.fn(), failure = vi.fn();
    const close = renderProofs(createProofRequest(photo(), "temperature"), frame, failure);
    await vi.advanceTimersByTimeAsync(0);
    close?.();
    resolve(new Blob());
    await vi.runAllTimersAsync();
    expect(gpu.render).toHaveBeenCalledOnce();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(frame).not.toHaveBeenCalled();
    expect(failure).not.toHaveBeenCalled();
    expect(gpu.disposeTexture).toHaveBeenCalledOnce();
    expect(gpu.disposeEngine).toHaveBeenCalledOnce();
  });

  it("reports a render failure without issuing the remaining exports", async () => {
    gpu.render.mockRejectedValueOnce(new Error("Context lost"));
    const failure = vi.fn();
    const close = renderProofs(createProofRequest(photo(), "brightness"), vi.fn(), failure);
    await vi.runAllTimersAsync();
    expect(failure).toHaveBeenCalledOnce();
    expect(gpu.render).toHaveBeenCalledOnce();
    expect(gpu.disposeTexture).toHaveBeenCalledOnce();
    expect(gpu.disposeEngine).toHaveBeenCalledOnce();
    close?.();
  });
});
