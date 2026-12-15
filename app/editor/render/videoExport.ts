/**
 * Video export of animated Creative Effects.
 *
 * Every frame is rendered by the same renderer as still exports, titles and
 * watermark included, then encoded on this device with WebCodecs and written
 * to an MP4 in memory. Nothing is uploaded.
 */
import { atTime, trackEnd } from "../text/subtitles";
import * as THREE from "three";
import { BufferTarget, canEncodeVideo, CanvasSource, Mp4OutputFormat, Output, QUALITY_HIGH, QUALITY_VERY_HIGH } from "mediabunny";
import type { EditorSettings, WatermarkSettings } from "../../types/editor";
import type { TextOverlaySettings } from "../../components/CinematicTextOverlay";
import type { GradeGraph } from "../../types/document";
import { EFFECT_BY_ID } from "../effects/catalog";
import type { CreativeEffect } from "../effects/settings";
import { cropSize } from "../../lib/cropGeometry";
import { IntaglioRenderer } from "./IntaglioRenderer";
import { ensureOverlayFonts, overlayAspect, renderOverlays } from "./overlayCompositor";

export interface VideoExportOptions {
  /** Short edge of the video in pixels (720, 1080, 2160). */
  shortEdge: number;
  fps: number;
  seconds: number;
  gradeGraph?: GradeGraph;
  overlays?: { text: TextOverlaySettings; watermark: WatermarkSettings };
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

/** Effects whose look moves with their phase control. */
export function isAnimated(layer: CreativeEffect): boolean {
  return layer.enabled && layer.opacity > 0 && Boolean(EFFECT_BY_ID.get(layer.effect)?.controls.some((control) => control.animated));
}

export function hasAnimatedEffects(settings: Pick<EditorSettings, "creativeEffects">): boolean {
  return (settings.creativeEffects ?? []).some(isAnimated);
}

// These shaders use phase as a unit-period angle or a wrapped coordinate.
// Other effects use an unwrapped value or a noise seed and would jump at a wrap.
const periodicPhase = new Set<CreativeEffect["effect"]>([
  "zigzag", "ripple", "crt", "scanline", "beacon", "disco", "kaleidoscope",
  "warpbloom", "glass-ripple", "jello", "waves", "thin-film", "signal-grid", "inlay",
]);

/** Shared playback for the live preview and the exported loop. */
export function frameSettings(settings: EditorSettings, progress: number, closingFrame = false): EditorSettings {
  const time = progress - Math.floor(progress);
  const excursion = (1 - Math.cos(time * 2 * Math.PI)) / 2;
  return {
    ...settings,
    creativeEffects: settings.creativeEffects.map((layer) => {
      if (time === 0 || !isAnimated(layer)) return layer;
      if (periodicPhase.has(layer.effect)) return { ...layer, phase: (layer.phase + time) % 1 };
      // Stepped shaders can choose a different seed even just below the saved
      // phase. Land exactly on it in the closing export frame.
      if (closingFrame) return layer;
      const end = layer.phase < 0.5 ? 1 : 0;
      return { ...layer, phase: layer.phase + (end - layer.phase) * excursion };
    }),
  };
}

/**
 * Video size for the cropped photo. Like "1080p", the short edge sets the size
 * (1080×1350 for 4:5, 1920×1080 for 16:9). Even dimensions, never upscaled.
 */
export function videoSize(sourceWidth: number, sourceHeight: number, crop: EditorSettings["crop"], shortEdge: number): { width: number; height: number } {
  const cropped = cropSize(sourceWidth, sourceHeight, crop);
  const scale = Math.min(1, shortEdge / Math.min(cropped.width, cropped.height));
  const even = (value: number) => Math.max(2, Math.min(Math.floor(value / 2), Math.round((value * scale) / 2)) * 2);
  return { width: even(cropped.width), height: even(cropped.height) };
}

export type VideoSupport = { ok: true } | { ok: false; reason: string };

const encodeQuality = (width: number, height: number) => Math.max(width, height) > 1920 ? QUALITY_VERY_HIGH : QUALITY_HIGH;

export async function videoSupport(width: number, height: number, fps: number): Promise<VideoSupport> {
  if (typeof VideoEncoder === "undefined") {
    return { ok: false, reason: "This device can’t encode H.264 video." };
  }
  const ok = await canEncodeVideo("avc", { width, height, frameRate: fps, quality: encodeQuality(width, height) }).catch(() => false);
  return ok ? { ok: true } : { ok: false, reason: `This device can’t encode ${width}×${height} H.264 video. Try a smaller size.` };
}

/** Render and encode the clip. Resolves with an MP4 file. */
export async function exportEffectVideo(sourceTexture: THREE.Texture, settings: EditorSettings, options: VideoExportOptions): Promise<Blob> {
  options.signal?.throwIfAborted();
  const image = sourceTexture.image as { width: number; height: number };
  const { width, height } = videoSize(image.width, image.height, settings.crop, options.shortEdge);
  const aspect = overlayAspect(image, settings.crop);
  const support = await videoSupport(width, height, options.fps);
  options.signal?.throwIfAborted();
  if (!support.ok) throw new Error(support.reason);

  // The 2D canvas adds titles to the graded frame for the encoder.
  const frame = document.createElement("canvas");
  frame.width = width;
  frame.height = height;
  const context = frame.getContext("2d", { alpha: false });
  if (!context) throw new Error("Video frame canvas could not be created.");

  const glCanvas = document.createElement("canvas");
  glCanvas.width = width;
  glCanvas.height = height;
  const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(width, height, false);

  const intaglio = new IntaglioRenderer();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target: new BufferTarget() });
  const source = new CanvasSource(frame, { codec: "avc", quality: encodeQuality(width, height), keyFrameInterval: 1 });
  output.addVideoTrack(source, { frameRate: options.fps });

  const total = Math.max(1, Math.round(options.fps * options.seconds));
  try {
    if (options.overlays) await ensureOverlayFonts(options.overlays, true);
    options.signal?.throwIfAborted();
    const animated = hasAnimatedEffects(settings);
    const titles = options.overlays?.text.titles;
    const timed = trackEnd(titles)>0;
    await output.start();
    for (let index = 0; index < total; index++) {
      options.signal?.throwIfAborted();
      // A subtitled still only needs one grading pass.
      if (animated || index === 0) intaglio.render({
        renderer,
        sourceTexture,
        settings: frameSettings(settings, index / total, index === total - 1),
        gradeGraph: options.gradeGraph,
        target: null,
        width,
        height,
      });
      context.drawImage(glCanvas, 0, 0, width, height);
      if (options.overlays) {
        const input = options.overlays;
        const overlays = timed && titles
          ? { ...input, text: { ...input.text, titles: atTime(titles, index / options.fps) } }
          : input;
        renderOverlays(context, width, height, overlays, aspect);
      }
      await source.add(index / options.fps, 1 / options.fps);
      options.onProgress?.((index + 1) / total);
    }
    options.signal?.throwIfAborted();
    await output.finalize();
    options.signal?.throwIfAborted();
    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer) throw new Error("The video encoder produced no data.");
    return new Blob([buffer], { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => undefined);
    throw error;
  } finally {
    intaglio.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
