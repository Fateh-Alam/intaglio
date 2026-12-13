"use client";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { isDesktopApp, usesTouchControls } from "../../lib/platform";
import type { EditorSettings } from "../../types/editor";
import type { GradeGraph } from "../../types/document";
import { nativeGradePath } from "./nativeGrade";
import { supportsWebDevelop, webDevelop, type LiveSurface } from "./webDevelop";

// Keep the most recent displayed frame during a drag. Changes arriving while
// compiling a shader invalidate its result. A different source is never shown.
export function useWebPreview(
  texture: THREE.Texture,
  settings: EditorSettings,
  grade: GradeGraph | undefined,
  width: number,
  height: number,
  enabled: boolean,
  gl: THREE.WebGLRenderer,
  invalidate: () => void,
) {
  const shown = useRef<{ input: THREE.Texture; frame: THREE.CanvasTexture; settings: EditorSettings } | null>(
    null,
  );
  const compatible = useMemo(() => {
    if (
      !enabled ||
      isDesktopApp() ||
      typeof navigator === "undefined" ||
      !navigator.gpu ||
      usesTouchControls() ||
      !(texture.image instanceof HTMLImageElement || texture.image instanceof HTMLCanvasElement) ||
      texture.image.width * texture.image.height > 32000000 ||
      settings.masks.some((m) => m.type === "brush")
    )
      return false;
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
      shown.current?.frame.dispose();
      shown.current = null;
      gl.domElement.removeAttribute("data-preview-engine");
    },
    [texture, live, gl],
  );
  useLayoutEffect(() => {
    const fallback = () => {
      shown.current?.frame.dispose();
      shown.current = null;
      gl.domElement.setAttribute("data-preview-engine", "webgl");
      invalidate();
    };
    if (!compatible) {
      fallback();
      return;
    }
    const job = new AbortController();
    const raf = requestAnimationFrame(() => {
      webDevelop(
        texture,
        settings,
        { format: "image/png", gradeGraph: grade, signal: job.signal },
        width,
        height,
        live,
      )
        .then((result) => {
          if (job.signal.aborted) return;
          if (!result) {
            fallback();
            return;
          }
          const frame = new THREE.CanvasTexture(result);
          frame.minFilter = THREE.LinearFilter;
          frame.generateMipmaps = false;
          frame.colorSpace = THREE.NoColorSpace;
          gl.initTexture(frame);
          shown.current?.frame.dispose();
          shown.current = { frame, input: texture, settings };
          gl.domElement.setAttribute("data-preview-engine", "webgpu");
          invalidate();
        })
        .catch(() => {
          if (!job.signal.aborted) fallback();
        });
    });
    return () => {
      cancelAnimationFrame(raf);
      job.abort();
    };
  }, [texture, settings, grade, width, height, compatible, gl, invalidate, live]);
  return () => (compatible && shown.current?.input === texture ? shown.current.frame : null);
}
