"use client";

import { useEffect, useRef } from "react";
import type { TextOverlaySettings } from "./CinematicTextOverlay";
import type { WatermarkSettings } from "../types/editor";
import { ensureOverlayFonts, hasVisibleOverlays, renderOverlays } from "../editor/render/overlayCompositor";

export default function RenderedOverlayCanvas({ text, watermark, aspect, zoom }: {
  text: TextOverlaySettings;
  watermark: WatermarkSettings;
  aspect?: number;
  zoom?: number;
}): React.ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const input = { text, watermark };
    if (!hasVisibleOverlays(input)) {
      canvas.width = canvas.height = 1;
      return;
    }
    let cancelled = false;
    let painted = false;
    const redraw = () => {
      if (cancelled) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      // The loupe scales the parent with CSS. Bound its backing store even
      // when only a small part of a very large photograph is visible.
      const ratio = Math.min(window.devicePixelRatio || 1, 2, 8192 / Math.max(rect.width, rect.height),
        Math.sqrt(8_000_000 / (rect.width * rect.height)));
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (painted && width === canvas.width && height === canvas.height) return;
      canvas.width = width;
      canvas.height = height;
      painted = true;
      const context = canvas.getContext("2d");
      if (context) renderOverlays(context, canvas.width, canvas.height, input, aspect);
    };
    const observer = new ResizeObserver(redraw);
    // A previous font request can resolve after a new edit or photo.
    void ensureOverlayFonts(input).then(() => {
      if (cancelled) return;
      redraw();
      observer.observe(canvas);
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
    // Transforms change the visible size without triggering ResizeObserver.
  }, [text, watermark, aspect, zoom]);
  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="Rendered text and watermark overlay" />;
}
