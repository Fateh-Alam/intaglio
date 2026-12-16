import { cropSize } from "../../lib/cropGeometry";
import { hasCreativeEffects } from "../effects/settings";
import type { EditorContextValue } from "../hooks/useEditorState";
import { ExportEngine, type ExportOptions } from "../render/ExportEngine";
import { dimensionsFromRenderInput } from "../render/RenderPass";
import { loadRenderSource } from "../render/sourceTexture";
import { exposureTexture } from "../studio/exposureAsset";
import { hasVisibleOverlays } from "../render/overlayCompositor";
import { proofCandidates, proofStageIssue, type ProofKey } from "./proofParameters";

export type ProofSource = Pick<EditorContextValue,
  "imageSrc" | "rawSource" | "rawDevelop" | "rawProgress" | "settings" | "gradeGraph" | "textOverlay" | "watermark"
>;

export function proofIssue(source: ProofSource, key: ProofKey | "looks") {
  const { imageSrc, rawProgress, rawSource, rawDevelop, settings, gradeGraph, textOverlay, watermark } = source;
  if (!imageSrc) return "Open a photo to compare proofs.";
  if (rawProgress) return "Wait for RAW development to finish, then reopen Proofs.";
  if (rawDevelop.enabled && !rawSource) return "Proofs need the developed RAW data. Reopen the original photo.";
  const issue = key === "looks" ? null : proofStageIssue(key, settings, gradeGraph);
  if (issue) return issue;
  const second = settings.secondExposure;
  if (second && second.opacity > 0 && !exposureTexture(second.assetId)) {
    return "The second photo is missing. Reconnect it before comparing proofs.";
  }
  if (key === "grain") {
    // The optical shader filters grain out of small previews. A detail tile
    // retains real grain, but compositing full-frame effects into it is unsafe.
    if (hasCreativeEffects(settings.creativeEffects) || (second && second.opacity > 0) ||
        hasVisibleOverlays({ text: textOverlay, watermark })) {
      return "Grain detail can’t include full-frame effects or overlays. Use Grain at 100% zoom instead.";
    }
  }
  return null;
}

export function createProofRequest(source: ProofSource, key: ProofKey) {
  const { settings } = source;
  const issue = proofIssue(source, key);
  const candidates = proofCandidates(key, settings[key]).map(candidate => ({
    ...candidate, settings: candidate.current ? settings : { ...settings, [key]: candidate.value },
  }));
  return { source, key, candidates, issue };
}

type ProofRequest = {
  source: ProofSource;
  key: ProofKey | "looks";
  edge?: number;
  candidates: { current: boolean; settings: ProofSource["settings"] }[];
  issue: string | null;
};

function proofSize(width: number, height: number, detail: boolean, edge=600): Pick<ExportOptions, "width" | "height" | "tileInfo"> {
  if (!detail) {
    const scale = Math.min(1, edge / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }
  const tileWidth = Math.min(width, 512);
  const tileHeight = Math.min(height, 512);
  return {
    width: tileWidth, height: tileHeight,
    tileInfo: {
      fullWidth: width, fullHeight: height, tileWidth, tileHeight,
      offsetX: Math.floor((width - tileWidth) / 2), offsetY: Math.floor((height - tileHeight) / 2),
    },
  };
}

/** One source and one renderer per explicit request. No resources survive the sheet. */
export function renderProofs(
  request: ProofRequest,
  onFrame: (index: number, url: string) => void,
  onFailure: () => void,
) {
  const { source, candidates, issue, key } = request;
  const { imageSrc, rawSource, settings, gradeGraph, textOverlay, watermark } = source;
  if (issue || !imageSrc) return;
  const controller = new AbortController();
  const { signal } = controller;
  const urls: string[] = [];

  const generate = async () => {
    const texture = await loadRenderSource(imageSrc, rawSource);
    const engine = new ExportEngine();
    try {
      const size = dimensionsFromRenderInput(texture);
      const cropped = cropSize(size.width, size.height, settings.crop);
      const dimensions = proofSize(cropped.width, cropped.height, key === "grain", request.edge);
      const current = candidates.findIndex(candidate => candidate.current);
      const order = candidates.map((_, index) => index).sort((a, b) => Math.abs(a - current) - Math.abs(b - current));
      for (const index of order) {
        if (signal.aborted) return;
        const blob = await engine.exportImage(texture, candidates[index].settings, {
          ...dimensions, gradeGraph, signal, format: "image/png",
          overlays: key === "grain" ? undefined : { text: textOverlay, watermark },
        });
        if (signal.aborted) return;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        onFrame(index, url);
        // Let input, paint and cancellation run before the next GPU pass.
        if (urls.length < candidates.length) await new Promise(resolve => setTimeout(resolve, 16));
      }
    } finally {
      texture.dispose();
      engine.dispose();
    }
  };

  // A quick change of variable or a Strict Mode remount can cancel before decode.
  const start = setTimeout(() => {
    void generate().catch(() => { if (!signal.aborted) onFailure(); });
  }, 0);
  return () => {
    clearTimeout(start);
    controller.abort();
    urls.forEach(url => URL.revokeObjectURL(url));
  };
}
