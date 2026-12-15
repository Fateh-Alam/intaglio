"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { isDesktopApp, usesTouchControls } from "../../lib/platform";
import type { EditorSettings, PerformanceMode } from "../../types/editor";
import type { GradeGraph } from "../../types/document";
import { nativeGradePath } from "./nativeGrade";
import { getLiveBrushStroke, onBrushTexturesChanged } from "./brushTextures";
import { IntaglioRenderer } from "./IntaglioRenderer";
import { PREVIEW_IDLE_MS, settledPreviewSize } from "./previewResolution";
import { supportsWebDevelop, webDevelop, type LiveSurface } from "./webDevelop";

type Frame = { input: THREE.Texture; frame: THREE.Texture; dispose: () => void };
type Size = { width: number; height: number };

// The display pass consumes encoded sRGB, exactly like the export encoder.
// Average the finished image during minification. Downsampling the source
// first changes small highlights, mask edges, grain, dithering and sorting.
function renderFullGL(
  gl: THREE.WebGLRenderer, texture: THREE.Texture, settings: EditorSettings,
  gradeGraph: GradeGraph | undefined, { width, height }: Size,
): Frame {
  const graph = new IntaglioRenderer();
  const previous = gl.getRenderTarget();
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.UnsignedByteType, depthBuffer: false, stencilBuffer: false,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    colorSpace: THREE.NoColorSpace,
  });
  try {
    graph.render({ renderer: gl, sourceTexture: texture, settings, gradeGraph, target, width, height });
    if (gl.getContext().isContextLost()) throw Error("Lost preview context");
    return { input: texture, frame: target.texture, dispose: () => target.dispose() };
  } catch (error) {
    target.dispose();
    throw error;
  } finally {
    gl.setRenderTarget(previous);
    graph.dispose();
  }
}

export function useWebPreview(
  texture: THREE.Texture,
  settings: EditorSettings,
  grade: GradeGraph | undefined,
  fit: Size,
  crop: Size,
  mode: PerformanceMode,
  enabled: boolean,
  zoomed: boolean,
  gl: THREE.WebGLRenderer,
  invalidate: () => void,
) {
  const shown = useRef<Frame | null>(null);
  const compatible = useMemo(() => {
    if (
      !enabled || isDesktopApp() || typeof navigator === "undefined" ||
      !navigator.gpu || usesTouchControls() ||
      !(texture.image instanceof HTMLImageElement || texture.image instanceof HTMLCanvasElement) ||
      texture.image.width * texture.image.height > 32000000
    ) return false;
    try {
      return !nativeGradePath(grade) && supportsWebDevelop(settings);
    } catch {
      return false;
    }
  }, [enabled, texture, grade, settings]);
  const live = useMemo<LiveSurface>(() => ({ canvas: document.createElement("canvas") }), []);
  useLayoutEffect(
    () => () => {
      live.source?.destroy();
      live.source = undefined;
      if (live.device && !/Apple/i.test(navigator.vendor)) live.canvas.getContext("webgpu")?.unconfigure();
      shown.current?.dispose();
      shown.current = null;
      gl.domElement.removeAttribute("data-preview-engine");
      gl.domElement.removeAttribute("data-preview-resolution");
    },
    [texture, live, gl],
  );
  useLayoutEffect(() => {
    const canvas = gl.domElement;
    let timer = 0;
    let raf = 0;
    let current: AbortController | undefined;
    const cancel = () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
      current?.abort();
    };
    const display = (result: Frame | null, engine: "webgl" | "webgpu", resolution: string) => {
      shown.current?.dispose();
      shown.current = result;
      canvas.setAttribute("data-preview-engine", engine);
      canvas.setAttribute("data-preview-resolution", resolution);
      invalidate();
    };
    if (!enabled) {
      display(null, "webgl", "inspect");
      return;
    }
    const high = settledPreviewSize(crop, fit, mode, gl.capabilities.maxTextureSize, usesTouchControls());
    const hasBrush = settings.masks.some(m => m.type === "brush");
    const render = async (size: Size, refine: boolean, signal: AbortSignal) => {
      const label = size.width === crop.width && size.height === crop.height ? "source" : refine ? "bounded" : "fit";
      if (compatible && (!hasBrush || refine)) {
        try {
          const result = await webDevelop(texture, settings,
            { format: "image/png", gradeGraph: grade, signal }, size.width, size.height, live);
          if (signal.aborted) return;
          if (result) {
            const frame = new THREE.CanvasTexture(result);
            frame.minFilter = refine ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
            frame.generateMipmaps = refine;
            frame.colorSpace = THREE.NoColorSpace;
            gl.initTexture(frame);
            display({ input: texture, frame, dispose: () => frame.dispose() }, "webgpu", label);
            return;
          }
        } catch {
          if (signal.aborted) return;
        }
      }
      if (refine) {
        try {
          display(renderFullGL(gl, texture, settings, grade, size), "webgl", label);
        } catch {
          // Preserve the fitted frame if the larger allocation is unavailable.
        }
      } else {
        display(null, "webgl", label);
      }
    };
    const start = () => {
      cancel();
      canvas.setAttribute("data-preview-resolution", "pending");
      const fastGPU = !zoomed && !hasBrush && compatible;
      if (!fastGPU) {
        const atSource = fit.width === crop.width && fit.height === crop.height;
        display(null, "webgl", zoomed ? "inspect" : atSource ? "source" : "fit");
      }
      if (hasBrush && settings.masks.some(m => getLiveBrushStroke(m.id))) return;
      const job = new AbortController();
      current = job;
      raf = requestAnimationFrame(async () => {
        // Keep the existing pixel-aligned tile for motion and 1:1 inspection.
        // Never allocate a full source just to fill the visible region.
        if (fastGPU) await render(fit, false, job.signal);
        if (!job.signal.aborted && high) {
          timer = window.setTimeout(() => void render(high, true, job.signal), PREVIEW_IDLE_MS);
        }
      });
    };
    start();
    const unsubscribe = hasBrush ? onBrushTexturesChanged(start) : undefined;
    return () => { cancel(); unsubscribe?.(); };
  }, [texture, settings, grade, fit, crop, mode, enabled, zoomed, compatible, gl, invalidate, live]);
  return () => (enabled && shown.current?.input === texture ? shown.current.frame : null);
}
