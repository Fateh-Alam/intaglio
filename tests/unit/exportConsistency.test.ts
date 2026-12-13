import { afterEach, describe, expect, it, vi } from "vitest";
import { Texture } from "three";
import { DEFAULT_TEXT_OVERLAY } from "../../app/components/CinematicTextOverlay";
import { loupeNeedsFullFrame } from "../../app/components/ImagePlane";
import { batchRawSettings } from "../../app/editor/components/BatchExportModal";
import { createProofRequest } from "../../app/editor/components/proofRenderer";
import { DEFAULT_SETTINGS, DEFAULT_WATERMARK } from "../../app/editor/pageTypes";
import { metalExport } from "../../app/editor/render/metalExport";
import { hasVisibleOverlays, renderOverlayBand, renderOverlays } from "../../app/editor/render/overlayCompositor";
import { originals } from "../../app/editor/render/sourceTexture";
import { loupeLayout, planLoupeRender } from "../../app/editor/shell/loupe";
import { normalizeExposure } from "../../app/editor/studio/model";
import { DEFAULT_TITLES } from "../../app/editor/text/titleModel";
import { createDefaultGradeGraph } from "../../app/lib/gradeGraph";
import { DEFAULT_RAW_DEVELOP_STATE, type RawDevelopState } from "../../app/types/document";

const invoke = vi.hoisted(() => vi.fn(async () => new ArrayBuffer(1)));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("../../app/editor/hooks/useEditorState", () => ({ useEditorState: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("preview and export inputs", () => {
  it("keeps the second exposure in whole-photo coordinates at either edge of a zoomed photo", () => {
    const secondExposure = normalizeExposure({ assetId: "exposure-" + "a".repeat(32) })!;
    const fullFrame = loupeNeedsFullFrame({ creativeEffects: [], secondExposure });
    for (const cx of [0.15, 0.85]) {
      const layout = loupeLayout({ width: 800, height: 600 }, { width: 720, height: 480 }, 5, cx, 0.5);
      expect(planLoupeRender(layout, { width: 6000, height: 4000 }, 2, fullFrame, 16384))
        .toMatchObject({ mode: "full", window: { x0: 0, y0: 0, x1: 1, y1: 1 } });
    }
    expect(loupeNeedsFullFrame({ creativeEffects: [], secondExposure: { ...secondExposure, opacity: 0 } })).toBe(false);
  });

  it("preserves RAW edits for the batch while letting each file provide its own camera data", () => {
    const edit: RawDevelopState = {
      ...DEFAULT_RAW_DEVELOP_STATE, enabled: true, orientation: 6,
      whiteBalance: "custom", temperature: 4500, tint: -8, exposureCompensation: 1,
      highlightMode: "reconstruct", demosaicQuality: "quality", blackLevel: 32, whiteLevel: 15000,
      decoder: { name: "libraw", version: "libraw-wasm-1.6.0", cameraSupported: true },
    };
    expect(batchRawSettings(edit)).toEqual({ ...edit, orientation: 1 });
    for (const whiteBalance of ["as-shot", "camera"] as const) {
      expect(batchRawSettings({ ...edit, whiteBalance })).toEqual({
        ...edit, whiteBalance, orientation: 1,
        temperature: DEFAULT_RAW_DEVELOP_STATE.temperature, tint: DEFAULT_RAW_DEVELOP_STATE.tint,
      });
    }
    expect(batchRawSettings({ ...edit, enabled: false })).toEqual(DEFAULT_RAW_DEVELOP_STATE);
  });
});

describe("title-free overlays", () => {
  it.each([
    { name: "matte", ratio: 2 as const, scrim: 0, rects: [[0, 0, 100, 25], [0, 75, 100, 25]] },
    { name: "scrim", ratio: 0 as const, scrim: 0.6, rects: [[0, 45, 100, 100 * 0.55]] },
  ])("includes the standalone $name in preview, JPEG bands and Metal, and blocks partial grain proofs", async ({ ratio, scrim, rects }) => {
    const titles = { ...DEFAULT_TITLES, layers: [], scrim, matte: { ...DEFAULT_TITLES.matte, ratio } };
    const overlays = { text: { ...DEFAULT_TEXT_OVERLAY, titles }, watermark: DEFAULT_WATERMARK };
    const context = {
      canvas: { height: 20 }, drawImage: vi.fn(), translate: vi.fn(), fillRect: vi.fn(),
      save: vi.fn(), restore: vi.fn(), createLinearGradient: () => ({ addColorStop: vi.fn() }),
    };
    const preview = context as unknown as CanvasRenderingContext2D;
    const png = new Blob(["overlay"]);
    vi.stubGlobal("document", { createElement: () => ({
      getContext: () => context, toBlob: (callback: BlobCallback) => callback(png),
    }) });
    renderOverlays(preview, 100, 100, overlays);
    expect(context.fillRect.mock.calls).toEqual(rects);
    context.fillRect.mockClear();
    renderOverlayBand(preview, 100, 100, 80, overlays);
    expect(context.translate).toHaveBeenCalledWith(0, -80);
    expect(context.fillRect.mock.calls).toEqual(rects);

    const texture = new Texture();
    const raw = new Uint16Array(100 * 100 * 3);
    originals.set(texture, { raw, width: 100, height: 100 });
    await metalExport(texture, DEFAULT_SETTINGS, { format: "image/png", overlays }, 100, 100);
    expect(invoke).toHaveBeenCalledWith("metal_finish", expect.objectContaining({
      job: expect.objectContaining({ lengths: [raw.byteLength, 0, png.size] }),
    }));

    const proof = createProofRequest({
      imageSrc: "blob:photo", rawSource: null, rawDevelop: DEFAULT_RAW_DEVELOP_STATE, rawProgress: null,
      settings: DEFAULT_SETTINGS, gradeGraph: createDefaultGradeGraph(),
      textOverlay: overlays.text, watermark: overlays.watermark,
    }, "grain");
    expect(proof.issue).toContain("overlays");
  });

  it("skips empty layers and retains nonempty titles and watermarks", () => {
    const overlays = { text: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK };
    expect(hasVisibleOverlays(overlays)).toBe(false);
    expect(hasVisibleOverlays({ ...overlays, watermark: { ...DEFAULT_WATERMARK, enabled: true, text: " " } })).toBe(false);
    expect(hasVisibleOverlays({ ...overlays, watermark: { ...DEFAULT_WATERMARK, enabled: true, text: "Studio" } })).toBe(true);
    const titles = { ...DEFAULT_TITLES, layers: [{ ...DEFAULT_TITLES.layers[0], enabled: true, text: "Title" }] };
    expect(hasVisibleOverlays({ ...overlays, text: { ...DEFAULT_TEXT_OVERLAY, titles } })).toBe(true);
  });
});
