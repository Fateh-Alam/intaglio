"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import * as THREE from "three";
import { SilvergrainLockup } from "../../components/brand/SilvergrainMark";
import { ModeMark } from "../../ui/ModeMark";
import { titles } from "../../ui/Interface";
import { DevSlider } from "../../ui/DevSlider";
import { EV } from "../../ui/sliderValues";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { markPhotoTexture } from "../render/sourceTexture";
import "./trial.css";

const modes = {
  tactile: { title: titles.tactile, description: "Sculpted tools. A little extra.", prompt: "Try moving the light." },
  classic: { title: titles.classic, description: "The classic layout. Quiet controls.", prompt: "Straight to the photo." },
} as const;
type Mode = keyof typeof modes;
type Preview = "loading" | "live" | "still" | "missing";

// One sample, one GPU context. Neither previewing a face nor adjusting its
// exposure visits the document, history, draft storage or tour renderer.
function useFirebird(exposure: number) {
  const image = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const brightness = useRef(exposure);
  const invalidate = useRef<(() => void) | null>(null);
  const [preview, setPreview] = useState<Preview>("loading");

  useEffect(() => {
    brightness.current = exposure;
    invalidate.current?.();
  }, [exposure]);

  useEffect(() => {
    const source = image.current!;
    const output = canvas.current!;
    let renderer: THREE.WebGLRenderer | undefined;
    let engine: IntaglioRenderer | undefined;
    let texture: THREE.Texture | undefined;
    let pending = 0;
    let disposed = false;
    const draw = () => {
      pending = 0;
      if (!renderer || !texture || !engine) return;
      // Keep the original 4:5 framing at every size. Bound the preview
      // allocation on high-DPI screens and resize only when the field changes.
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      const unit = Math.max(1, Math.round(Math.min(output.clientWidth / 4 * scale, output.clientHeight / 5 * scale, 260)));
      const width = 4 * unit, height = 5 * unit;
      try {
        if (output.width !== width || output.height !== height) renderer.setSize(width, height, false);
        engine.render({
          renderer, sourceTexture: texture, width, height, target: null,
          settings: { ...DEFAULT_SETTINGS, brightness: brightness.current },
        });
        setPreview("live");
      } catch {
        fallback();
      }
    };
    const schedule = () => {
      if (!pending) pending = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(schedule);
    const dispose = () => {
      invalidate.current = null;
      cancelAnimationFrame(pending);
      observer.disconnect();
      output.removeEventListener("webglcontextlost", fallback);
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
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        texture = markPhotoTexture(new THREE.Texture(source));
        engine = new IntaglioRenderer();
        output.addEventListener("webglcontextlost", fallback);
        observer.observe(output);
        invalidate.current = schedule;
        schedule();
      } catch {
        fallback();
      }
    }, () => { if (!disposed) setPreview("missing"); });
    return () => { disposed = true; dispose(); };
  }, []);

  return { image, canvas, preview };
}

function Exposure({ mode, exposure, setExposure, disabled, resting = false }: {
  mode: Mode;
  exposure: number;
  setExposure: (value: number) => void;
  disabled: boolean;
  resting?: boolean;
}) {
  return (
    <div className={mode === "classic" ? "trial-face ui-root" : "trial-face"}
      data-personality={mode === "tactile" ? "" : undefined} inert={resting} aria-hidden={resting || undefined}>
      <div className="sg-basic">
        <DevSlider label="Exposure" min={-5} max={5} step={0.05} exposureScale
          value={exposure} display={EV} onChange={setExposure} disabled={disabled} />
      </div>
    </div>
  );
}

export function InterfaceTrial({ onChoose }: { onChoose: (mode: Mode | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  const [exposure, setExposure] = useState(0);
  const { image, canvas, preview } = useFirebird(exposure);
  const disabled = preview !== "live";
  const drag = useRef<{ id: number; x: number; start: number } | null>(null);
  const used = useRef(false);
  const [impression, setImpression] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    element.focus({ preventScroll: true });
    return () => element.close();
  }, []);

  useEffect(() => {
    if (!impression) return;
    const timer = window.setTimeout(() => setImpression(null), 1700);
    return () => window.clearTimeout(timer);
  }, [impression]);

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || !mode || event.button !== 0 || !event.isPrimary || !(event.target as Element).closest(".sg-track")) return;
    drag.current = { id: event.pointerId, x: event.clientX, start: exposure };
    setImpression(null);
  };
  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held || held.id !== event.pointerId) return;
    drag.current = null;
    if (mode !== "tactile" || used.current || Math.abs(held.x - event.clientX) < 4 || held.start === exposure) return;
    const track = event.currentTarget.querySelector(".sg-track")!.getBoundingClientRect();
    const block = event.currentTarget.getBoundingClientRect();
    const start = (held.start + 5) / 10 * track.width;
    const end = (exposure + 5) / 10 * track.width;
    // Leave the impression behind the thumb, clear of its readout.
    const x = end > start ? Math.min(start - 24, end - 70) : Math.max(start + 24, end + 70);
    used.current = true;
    setImpression({
      left: track.left - block.left + Math.max(18, Math.min(track.width - 18, x)),
      top: track.top - block.top + track.height * 0.42,
    });
  };

  const finish = (next: Mode | null) => { if (!drag.current) onChoose(next); };
  const choose = (next: Mode) => {
    if (drag.current) return;
    setImpression(null);
    setMode(next);
  };

  return (
    <dialog ref={dialog} tabIndex={-1} className="sg-trial" aria-label="Choose an interface" data-trial={mode ?? "neutral"}
      onCancel={(event) => { event.preventDefault(); finish(null); }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" && event.target instanceof HTMLInputElement) event.preventDefault();
      }}>
      <div className="trial-layout">
        <header>
          <div className="trial-brand"><SilvergrainLockup size={32} /><span>First Light</span></div>
          <button type="button" className="trial-later" onClick={() => finish(null)}>Decide later</button>
        </header>
        <div className="trial-stage">
          <h1><span>How are we</span>{" "}<span>editing today?</span></h1>
          <figure>
            {/* The unoptimized local source doubles as a still fallback and the renderer's texture. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img ref={image} src="/demo.jpg" width={2000} height={2500} fetchPriority="high" draggable={false}
              alt="A dark green Firebird parked against a pale wall" hidden={preview === "missing"} />
            <canvas ref={canvas} data-live={preview === "live" || undefined} aria-hidden />
            {preview === "missing" && <p role="status">The sample photo couldn’t load.</p>}
          </figure>
        </div>
        <section aria-label="Interface" className="trial-tools">
          <div className="trial-names">
            {(["tactile", "classic"] as const).map((name) => (
              <button type="button" key={name} aria-label={modes[name].title} aria-pressed={mode === name}
                aria-describedby={`trial-${name}`} onClick={() => choose(name)}>
                <strong><ModeMark mode={name} />{modes[name].title}</strong>
                <span id={`trial-${name}`}>{modes[name].description}</span>
              </button>
            ))}
          </div>
          <div className="trial-control" onPointerDownCapture={beginDrag} onPointerUpCapture={endDrag}
            onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}>
            {mode ? (
              <Exposure mode={mode} exposure={exposure} setExposure={setExposure} disabled={disabled} />
            ) : (
              <>
                <Exposure mode="tactile" exposure={0} setExposure={setExposure} disabled={false} resting />
                <Exposure mode="classic" exposure={0} setExposure={setExposure} disabled={false} resting />
              </>
            )}
            {impression && <span aria-hidden className="trial-impression" style={impression}>noice.</span>}
          </div>
          <footer>
            <p role="status">{preview === "still" ? "Live exposure needs WebGL." : preview === "missing" ? "You can still choose an interface." :
              mode ? modes[mode].prompt : "Same tools. Same photo. Switch anytime."}</p>
            {mode && <button type="button" onClick={() => finish(mode)}>Use {modes[mode].title}</button>}
          </footer>
        </section>
      </div>
    </dialog>
  );
}
