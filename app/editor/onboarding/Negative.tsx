"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import type { EditorSettings } from "../../types/editor";
import { EV, formatSliderValue } from "../../ui/sliderValues";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { markPhotoTexture } from "../render/sourceTexture";
import { exposureTexture, prepareExposure } from "../studio/exposureAsset";
import { Emulsion, type ExposureTransition } from "./Emulsion";
import { exposureId, printLut } from "./shots";

import { negativeSettings, type Look } from "./looks";

type Preview = "loading" | "live" | "still" | "missing";

// A scope sample reads back GPU pixels. On a busy device, reading just
// before completion would block the camera for the rest of that draw.
const readers = new WeakMap<HTMLCanvasElement, () => boolean>();
export function canSample(canvas: HTMLCanvasElement) {
  return readers.get(canvas)?.() ?? true;
}

// One context for all chapters. The editor's document, history and draft
// remain untouched, including during press-and-hold comparisons.
function useFirebird(ev: number, look: Look, original: boolean, shot?: Partial<EditorSettings>, mix?: ExposureTransition) {
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const transition = useRef<ExposureTransition | undefined>(undefined);
  const settings = useRef(DEFAULT_SETTINGS);
  const invalidate = useRef<(() => void) | null>(null);
  const [preview, setPreview] = useState<Preview>("loading");

  useEffect(() => {
    const next = original ? DEFAULT_SETTINGS : { ...DEFAULT_SETTINGS, ...(shot ?? negativeSettings(ev, look)) };
    // The loupe, masks and proof sheet can move while the underlying print
    // stays still. Don't run another grade until a setting actually changes.
    const previous = settings.current;
    const changed = transition.current?.id !== mix?.id || transition.current?.progress !== mix?.progress;
    transition.current = mix;
    const keys = Object.keys(next) as (keyof EditorSettings)[];
    if (!changed && keys.length === Object.keys(previous).length && keys.every(key => next[key] === previous[key])) return;
    settings.current = next;
    invalidate.current?.();
  }, [ev, look, original, shot, mix]);

  useEffect(() => {
    const source = image.current!;
    const output = canvas.current!;
    let renderer: THREE.WebGLRenderer | undefined;
    let engine: IntaglioRenderer | undefined;
    let texture: THREE.Texture | undefined;
    // Studio keeps weak references. Keep this texture alive only for this
    // preview and use a private key outside the document asset namespace.
    let second: THREE.Texture | undefined;
    const controller = new AbortController();
    let pending = 0;
    let disposed = false;
    let gl: WebGL2RenderingContext | undefined;
    let fence: WebGLSync | null = null;
    const emulsion = new Emulsion();
    let revision = 0;
    let submitted = 0;
    let slowFrames = 0;
    let reduceMasks = false;
    const draw = () => {
      pending = 0;
      if (!renderer || !texture || !engine) return;
      // Poll without blocking the film clock. Coalesce settings while a slow
      // GPU is drawing so the next submission is always the current grade.
      const travelling = !!output.closest(".op[data-travel]");
      if (gl && fence) {
        if (travelling && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
          schedule();
          return;
        }
        gl.deleteSync(fence);
        fence = null;
        if (travelling) {
          const elapsed = performance.now() - submitted;
          if (elapsed > 75 && elapsed < 500) slowFrames = Math.min(8, slowFrames + 1);
          else if (elapsed < 42) slowFrames = Math.max(0, slowFrames - 1);
          // Recover only after a run of quicker draws, between masks.
          if (slowFrames >= 3) reduceMasks = true;
          else if (!slowFrames && !settings.current.adjustmentLayers.length) reduceMasks = false;
        }
      }
      // Keep the full 4:5 composition. Ease load only for animated masks on
      // a struggling GPU. Inspection and the final edit use the full buffer.
      // The travelling camera, paper flip and style desk all share one negative.
      // Resizing it on layout changes invalidated the graph at both shutter hits.
      const limit = travelling && reduceMasks && settings.current.adjustmentLayers.length ? 152 : 240;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const unit = Math.max(1, Math.round(Math.min(window.innerWidth * .16 * scale, limit)));
      const width = 4 * unit, height = 5 * unit;
      try {
        if (output.width !== width || output.height !== height) renderer.setSize(width, height, false);
        // Warm the first monochrome grade and curtain while the opening
        // is stationary. The real first frame replaces this draw in the
        // same task, before WebGL can present it or publish a revision.
        if (!revision && !travelling && output.closest('.op[data-scene="opening"]')) {
          const silver = { ...DEFAULT_SETTINGS, ...negativeSettings(.65, "silver") };
          engine.render({ renderer, sourceTexture: texture, width, height, target: null, settings: silver });
          emulsion.prime(renderer);
        }
        emulsion.before(renderer, transition.current);
        engine.render({ renderer, sourceTexture: texture, width, height, target: null, settings: settings.current });
        emulsion.after(renderer, transition.current);
        output.dataset.revision = String(++revision);
        if (gl && travelling) {
          submitted = performance.now();
          fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        }
        setPreview("live");
      } catch {
        fallback();
      }
    };
    const schedule = () => {
      if (!disposed && !pending) pending = requestAnimationFrame(draw);
    };
    window.addEventListener("resize", schedule);
    const dispose = () => {
      disposed = true;
      invalidate.current = null;
      readers.delete(output);
      cancelAnimationFrame(pending);
      window.removeEventListener("resize", schedule);
      output.removeEventListener("webglcontextlost", fallback);
      controller.abort();
      if (gl && fence) gl.deleteSync(fence);
      second?.dispose();
      printLut?.dispose();
      emulsion.dispose();
      engine?.dispose();
      texture?.dispose();
      renderer?.dispose();
      engine = texture = renderer = undefined;
    };
    function fallback() {
      dispose();
      setPreview("still");
    }
    source.decode().then(() => {
      if (disposed) return;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: output, antialias: false, alpha: false, preserveDrawingBuffer: true });
        const context = renderer.getContext();
        if ("fenceSync" in context) {
          gl = context;
          readers.set(output, () => !fence || context.clientWaitSync(fence, 0, 0) !== context.TIMEOUT_EXPIRED);
        }
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        texture = markPhotoTexture(new THREE.Texture(source));
        engine = new IntaglioRenderer();
        output.addEventListener("webglcontextlost", fallback);

        // Load the bundled Studio practice frame independently of the hero.
        // A missing secondary asset must never disable the Firebird renderer.
        void fetch("/samples/aurora.jpg", { signal: controller.signal }).then(async response => {
          if (!response.ok || disposed) return;
          const blob = await response.blob();
          if (disposed) return;
          await prepareExposure(exposureId, blob);
          second = exposureTexture(exposureId);
          if (disposed) second?.dispose();
          else if (settings.current.secondExposure) schedule();
        }).catch(() => { /* Aborted or unavailable offline. */ });
        invalidate.current = schedule;
        schedule();
      } catch {
        fallback();
      }
    }, () => { if (!disposed) setPreview("missing"); });
    return dispose;
  }, []);

  return { image, canvas, preview };
}

type NegativeProps = { mix?: ExposureTransition; ev: number; look: Look; original: boolean; shot?: Partial<EditorSettings>; setEv?: (value: number) => void };
const frame = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" } as const;

export function Negative({ mix, ev, look, original, shot, setEv }: NegativeProps) {
  const { image, canvas, preview } = useFirebird(ev, look, original, shot, mix);
  const drag = useRef<{ id: number; y: number; ev: number; perStop: number } | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number } | null>(null);
  const interactive = setEv && !shot && !original && preview === "live";

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!interactive || !start || start.id !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const next = start.ev + (start.y - event.clientY) / start.perStop;
    setEv(Math.max(-2, Math.min(2, Math.round(next * 20) / 20)));
    setPoint({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    if (!interactive || !event.isPrimary || event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const height = event.currentTarget.getBoundingClientRect().height;
    drag.current = { id: event.pointerId, y: event.clientY, ev, perStop: Math.min(140, height / 4) };
    move(event);
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setPoint(null);
  }

  return (
    <div data-preview={preview} onPointerDown={begin} onPointerMove={move} onPointerUp={end}
      onPointerCancel={end} onLostPointerCapture={end}
      style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden", userSelect: "none",
        cursor: interactive ? "ns-resize" : undefined, touchAction: interactive ? "none" : undefined }}>
      {/* The local source doubles as both a texture and the fallback still. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={image} src="/demo.jpg" width={2000} height={2500} fetchPriority="high" draggable={false}
        style={frame} alt="A dark green Firebird parked against a pale wall" hidden={preview === "missing"} />
      <canvas ref={canvas} data-testid="first-light-engine" data-live={preview === "live" || undefined}
        style={{ ...frame, visibility: preview === "live" ? "visible" : "hidden" }} aria-hidden />
      {point && interactive && (
        <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", color: "#fff8ea" }}>
          <span style={{ position: "absolute", left: point.x, top: point.y, transform: "translate(-50%, -50%)",
            width: 34, height: 34, borderRadius: "50%", border: "2px solid currentColor", boxShadow: "0 0 0 1px #0006, 0 2px 12px #0005" }} />
          <span style={{ position: "absolute", left: `clamp(52px, ${point.x}px, 100% - 52px)`,
            top: `clamp(18px, ${point.y < 65 ? point.y + 46 : point.y - 46}px, 100% - 18px)`,
            transform: "translate(-50%, -50%)", padding: "6px 10px", borderRadius: 5,
            background: "#151411e6", font: "600 13px/1.2 ui-monospace, monospace", whiteSpace: "nowrap" }}>
            {formatSliderValue(ev,EV)} EV
          </span>
        </div>
      )}
      {(preview === "missing" || preview === "still") && (
        <span role="status" style={{ position: "absolute", bottom: 12, left: 12, right: 12,
          color: "#fff8ea", background: "#151411e6", padding: 8, fontSize: 13, textAlign: "center" }}>
          {preview === "missing" ? "The sample photo couldn’t load." : "Showing the original. Live edits need WebGL."}
        </span>
      )}
    </div>
  );
}
