"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { flushSync } from "react-dom";
import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { markPhotoTexture } from "../render/sourceTexture";
import type { EditorSettings } from "../../types/editor";
import { SilvergrainMark } from "../../components/brand/SilvergrainMark";
import { BRAND } from "../../lib/brand";
import { buildChapters, type IntroChapter, type IntroDestination, type Pointer, type Readout } from "./chapters";
import { GrainField, type Rect } from "./grainField";
import { forgetPhrase, loadSeal, openSeal, type Keepsake } from "./keepsake";
import "./firstLight.css";

const PHOTO = "/demo.jpg";
const PHOTO_ASPECT = 2000 / 2500;
const GRAINS = 42_000;
const RENDER_PASSES = 16;
const MARK_HOLD_MS = 1600;

export type IntroExit = { kind: "sample"; destination?: IntroDestination } | { kind: "open" } | { kind: "close" };

interface Layout { photo: Rect; word: Rect; wide: boolean; width: number; height: number }

function computeLayout(width: number, height: number): Layout {
  const wide = width >= 960;
  if (wide) {
    const top = 76, bottom = 112;
    const availableHeight = height - top - bottom;
    const availableWidth = width * 0.56 - 72;
    const photoHeight = Math.min(availableHeight, availableWidth / PHOTO_ASPECT);
    const photoWidth = photoHeight * PHOTO_ASPECT;
    const photo = { x: Math.max(48, width * 0.56 - photoWidth - 24), y: top + (availableHeight - photoHeight) / 2, width: photoWidth, height: photoHeight };
    return { photo, word: { x: width * 0.1, y: height * 0.34, width: width * 0.8, height: Math.min(220, height * 0.24) }, wide, width, height };
  }
  const photoHeight = Math.min(height * 0.4, Math.max(height * 0.23, height - 460), (width - 32) / PHOTO_ASPECT);
  const photoWidth = photoHeight * PHOTO_ASPECT;
  const photo = { x: (width - photoWidth) / 2, y: 64, width: photoWidth, height: photoHeight };
  return { photo, word: { x: 16, y: height * 0.3, width: width - 32, height: Math.min(140, height * 0.18) }, wide, width, height };
}

/** Moves numbers toward the target each frame; anything else switches at once. */
function approach(current: Partial<EditorSettings>, target: Partial<EditorSettings>, alpha: number): Partial<EditorSettings> {
  const fallback = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(current), ...Object.keys(target)])) {
    const a = key in current ? (current as Record<string, unknown>)[key] : fallback[key];
    const b = key in target ? (target as Record<string, unknown>)[key] : fallback[key];
    out[key] = glide(a, b, alpha);
  }
  return out as Partial<EditorSettings>;
}

function glide(a: unknown, b: unknown, alpha: number): unknown {
  if (typeof a === "number" && typeof b === "number") return Math.abs(b - a) < 1e-4 ? b : a + (b - a) * alpha;
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b) && Object.getPrototypeOf(a) === Object.prototype) {
    const out: Record<string, unknown> = {};
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) out[key] = glide((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], alpha);
    return out;
  }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item) => item && typeof item === "object" && "x" in item && "y" in item && !("id" in item))) {
    return a.map((item, index) => glide(item, b[index], alpha));
  }
  return b;
}

const easeInOut = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function drawHistogram(source: HTMLCanvasElement, sample: HTMLCanvasElement, target: HTMLCanvasElement) {
  const sampleContext = sample.getContext("2d", { willReadFrequently: true });
  const context = target.getContext("2d");
  if (!sampleContext || !context) return;
  sampleContext.drawImage(source, 0, 0, sample.width, sample.height);
  const pixels = sampleContext.getImageData(0, 0, sample.width, sample.height).data;
  const bins = 64;
  const channels = [new Float32Array(bins), new Float32Array(bins), new Float32Array(bins)];
  for (let i = 0; i < pixels.length; i += 4) for (let c = 0; c < 3; c++) channels[c][pixels[i + c] >> 2]++;
  const peak = Math.max(1, ...channels.flatMap((channel) => Array.from(channel).slice(1, bins - 1)));
  const { width, height } = target;
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = "lighter";
  ["rgba(255,90,80,0.55)", "rgba(90,220,120,0.5)", "rgba(90,140,255,0.6)"].forEach((color, c) => {
    context.beginPath();
    context.moveTo(0, height);
    for (let b = 0; b < bins; b++) context.lineTo((b / (bins - 1)) * width, height - Math.min(1, channels[c][b] / peak) * (height - 2));
    context.lineTo(width, height);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  });
  context.globalCompositeOperation = "source-over";
}

export function FirstLight({ exit, studio, linkPhrase }: { exit: (choice: IntroExit) => void; studio: boolean; linkPhrase: string | null }) {
  const chapters = useMemo<IntroChapter[]>(() => buildChapters({ studio }), [studio]);
  const last = chapters.length;
  const dialog = useRef<HTMLDialogElement>(null);
  const rail = useRef<HTMLElement>(null);
  const grainCanvas = useRef<HTMLCanvasElement>(null);
  const engineCanvas = useRef<HTMLCanvasElement>(null);
  const histogram = useRef<HTMLCanvasElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [index, setIndex] = useState(0);
  const [developed, setDeveloped] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [engineFailed, setEngineFailed] = useState(false);
  const [grainFailed, setGrainFailed] = useState(false);
  const [readouts, setReadouts] = useState<Readout[]>([]);
  const [caption, setCaption] = useState<string | undefined>();
  const [fps, setFps] = useState(0);
  const [stats, setStats] = useState({ frames: 0, megapixels: 0, requests: 0 });
  const [keepsake, setKeepsake] = useState<Keepsake | null>(null);
  const [keepsakeStage, setKeepsakeStage] = useState<"none" | "words" | "photo">("none");
  const [phraseOpen, setPhraseOpen] = useState(false);
  const phraseInput = useRef<HTMLInputElement>(null);
  const markStart = useRef<number | null>(null);
  const markTimer = useRef<number | undefined>(undefined);
  const [reducedMotion, setReducedMotion] = useState(() => typeof window !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches);

  const developedRef = useRef(false);
  const keepsakeRef = useRef<Keepsake | null>(null);
  const goRef = useRef<(next: number) => void>(() => {});
  const linkPhraseRef = useRef(false);
  const [keepsakePhotoUrl, setKeepsakePhotoUrl] = useState<string | null>(null);
  const keepsakeImage = useRef<HTMLImageElement | null>(null);
  const state = useRef({
    index: 0, chapterStart: 0, developAt: -1, arrivedAt: 0,
    pointer: { x: 0.5, y: 0.5, live: false } as Pointer, lastMove: -Infinity, screenPointer: { x: -9999, y: -9999 },
    displayed: {} as Partial<EditorSettings>, effectStep: 0,
    frames: 0, pixels: 0, startedAt: 0, photoLoadedAt: Infinity,
    typed: "", keepsakeAt: -1,
  });

  const go = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(last, next));
    const s = state.current;
    if (clamped === s.index) return;
    if (clamped === 0) {
      s.arrivedAt = performance.now();
      s.developAt = -1;
      developedRef.current = false;
      setDeveloped(false);
    }
    if (s.index === 0 && clamped > 0 && s.developAt < 0) s.developAt = performance.now();
    s.index = clamped;
    s.chapterStart = performance.now();
    s.effectStep = 0;
    setIndex(clamped);
  }, [last]);

  useEffect(() => { goRef.current = go; }, [go]);
  const cancelMarkHold = useCallback(() => {
    window.clearTimeout(markTimer.current);
    markStart.current = null;
  }, []);
  useEffect(() => cancelMarkHold, [cancelMarkHold]);
  useEffect(() => {
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(preference.matches);
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const strip = rail.current;
    const selected = strip?.querySelector<HTMLElement>("[aria-current]");
    if (strip && selected && strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft = selected.offsetLeft - (strip.clientWidth - selected.offsetWidth) / 2;
    }
  }, [index, layout]);

  useEffect(() => {
    if (!keepsake?.photo) return;
    const bytes = Uint8Array.from(atob(keepsake.photo), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: bytes[0] === 0x89 ? "image/png" : "image/jpeg" }));
    const photo = new Image();
    photo.onload = () => { keepsakeImage.current = photo; setKeepsakePhotoUrl(url); };
    photo.src = url;
    return () => { photo.onload = null; keepsakeImage.current = null; URL.revokeObjectURL(url); };
  }, [keepsake]);

  // Layout follows the window.
  useEffect(() => {
    const update = () => setLayout(computeLayout(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    // Start focus on the stage, not the first button, so typing never presses Skip.
    element?.focus({ preventScroll: true });
    return () => element?.close();
  }, []);

  // The render loop: grains, the engine, the histogram and the live readouts.
  useEffect(() => {
    if (!layout) return;
    const s = state.current;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    let grains: GrainField | null = null;
    let renderer: THREE.WebGLRenderer | null = null;
    let engine: IntaglioRenderer | null = null;
    let texture: THREE.Texture | null = null;
    let disposed = false;
    let frame = 0;
    let wordsSet = false, photoSet = false, revealed = false;
    let lastReducedFrame = "";
    let lastUi = 0, fpsFrames = 0, fpsSince = performance.now();
    const sample = document.createElement("canvas");
    sample.width = 96; sample.height = 120;
    s.startedAt = performance.now();
    s.arrivedAt = performance.now();
    if (!reducedMotion) {
      try {
        grains = new GrainField(grainCanvas.current!, GRAINS);
        grains.resize(layout.width, layout.height, ratio);
        grains.scatter();
        setGrainFailed(false);
      } catch { setGrainFailed(true); }
    }

    const image = new Image();
    image.decoding = "async";
    image.src = PHOTO;
    image.onload = async () => {
      if (disposed) return;
      s.photoLoadedAt = performance.now();
      if (grains) {
        grains.setPhoto(image, layout.photo);
        const family = getComputedStyle(document.documentElement).getPropertyValue("--font-brand-serif").trim() || "Georgia";
        try { await document.fonts.load(`300 120px ${family}`); } catch { /* use the fallback face */ }
        if (disposed) return;
        grains.setWords([BRAND.name], family, layout.word, 300);
      }
      try {
        const canvas = engineCanvas.current!;
        const scale = Math.min(ratio, 1.5, 1500 / Math.max(layout.photo.width, layout.photo.height));
        canvas.width = Math.round(layout.photo.width * scale);
        canvas.height = Math.round(layout.photo.height * scale);
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setSize(canvas.width, canvas.height, false);
        texture = markPhotoTexture(new THREE.Texture(image));
        texture.needsUpdate = true;
        engine = new IntaglioRenderer();
        setEngineFailed(false);
        setEngineReady(true);
      } catch { setEngineFailed(true); }
    };

    const tick = () => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const seconds = (now - s.startedAt) / 1000;

      // Pointer: live while the person has moved recently.
      s.pointer.live = reducedMotion ? Number.isFinite(s.lastMove) : now - s.lastMove < 2400;

      if (grains && !revealed && (s.keepsakeAt >= 0 || !developedRef.current || now - s.developAt < 3800)) {
        const u = grains.uniforms;
        u.uTime.value = seconds;
        u.uPointer.value.set(s.screenPointer.x, s.screenPointer.y);
        u.uPush.value += ((now - s.lastMove < 600 ? 1 : 0) - u.uPush.value) * 0.08;
        const sinceArrive = (now - s.arrivedAt) / 1000;
        if (s.keepsakeAt < 0) {
          u.uWord.value = easeInOut((sinceArrive - 0.9) / 2.6);
          u.uDevelop.value = s.developAt < 0 ? 0 : easeInOut((now - s.developAt) / 2800);
          // Nobody scrolled: develop on our own after a while.
          if (s.developAt < 0 && sinceArrive > 9.5 && s.index === 0 && !linkPhraseRef.current) goRef.current(1);
        } else {
          const k = (now - s.keepsakeAt) / 1000;
          // Photo returns to grain, grain to dust, dust to their words, then to their photograph.
          u.uDevelop.value = k < 2.2 ? 1 - easeInOut(k / 2.2) : photoSet ? easeInOut((k - 12) / 3.4) : 0;
          u.uWord.value = k < 2.2 ? 1 : k < 3.6 ? 1 - easeInOut((k - 2.2) / 1.4) : easeInOut((k - 3.9) / 2.8);
        }
        const develop = u.uDevelop.value;
        if (develop >= 1 && !developedRef.current && s.keepsakeAt < 0) { developedRef.current = true; setDeveloped(true); }
        grains.render();
      }

      const gift = keepsakeRef.current;
      if (gift && !revealed) {
        const elapsed = (now - s.keepsakeAt) / 1000;
        if (grains && !wordsSet && elapsed >= 3.6) {
          const family = getComputedStyle(document.documentElement).getPropertyValue("--font-brand-serif").trim() || "Georgia";
          grains.setWords(gift.lines, family, { x: layout.width * 0.08, y: layout.height * 0.18, width: layout.width * 0.84, height: layout.height * 0.6 }, 300);
          wordsSet = true;
          setKeepsakeStage("words");
        }
        const photo = keepsakeImage.current;
        if (grains && photo && !photoSet && wordsSet) {
          const aspect = photo.naturalWidth / photo.naturalHeight;
          const height = Math.min(layout.height - 160, (layout.width - 96) / aspect);
          grains.setPhoto(photo, { x: (layout.width - height * aspect) / 2, y: (layout.height - height) / 2, width: height * aspect, height });
          photoSet = true;
        }
        if (!grains || elapsed >= (gift.photo ? 15.8 : 12.6)) {
          revealed = true;
          setKeepsakeStage("photo");
        }
      }

      if (renderer && engine && texture && s.index > 0 && !gift) {
        const chapter = chapters[s.index - 1];
        if (reducedMotion) {
          const key = [s.index, s.effectStep, s.pointer.live, s.pointer.x, s.pointer.y].join("/");
          if (lastReducedFrame === key) return;
          lastReducedFrame = key;
        }
        const t = reducedMotion ? 2.2 : (now - s.chapterStart) / 1000;
        const target = chapter.frame(t + (chapter.id === "effects" ? s.effectStep * 1.9 : 0), s.pointer);
        const alpha = now - s.chapterStart < 1200 ? 0.07 : s.pointer.live ? 0.22 : 0.12;
        s.displayed = reducedMotion ? target.settings : approach(s.displayed, target.settings, alpha);
        engine.render({ renderer, sourceTexture: texture, settings: { ...DEFAULT_SETTINGS, ...s.displayed } as EditorSettings, target: null, width: renderer.domElement.width, height: renderer.domElement.height });
        s.frames++;
        s.pixels += renderer.domElement.width * renderer.domElement.height;
        fpsFrames++;
        if (histogram.current && (reducedMotion || s.frames % 4 === 0)) drawHistogram(renderer.domElement, sample, histogram.current);
        if (reducedMotion || now - lastUi > 120) {
          lastUi = now;
          setReadouts(target.readouts);
          setCaption(target.caption);
          if (now - fpsSince > 800) { setFps(Math.round((fpsFrames * 1000) / (now - fpsSince))); fpsFrames = 0; fpsSince = now; }
          if (s.index === last) {
            const requests = performance.getEntriesByType("resource").filter((entry) => entry.startTime > s.photoLoadedAt).length;
            setStats({ frames: s.frames, megapixels: s.pixels / 1e6, requests });
          }
        }
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      grains?.dispose();
      engine?.dispose();
      texture?.dispose();
      renderer?.dispose();
    };
    // The loop reads live values from refs; it restarts only on layout changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, chapters, reducedMotion]);

  const unlock = useCallback(async (phrase: string) => {
    const seal = await loadSeal();
    if (!seal) return false;
    const opened = await openSeal(seal, phrase);
    if (!opened) return false;
    forgetPhrase();
    keepsakeRef.current = opened;
    setKeepsake(opened);
    setPhraseOpen(false);
    const s = state.current;
    s.keepsakeAt = performance.now();
    s.typed = "";
    return true;
  }, []);

  useEffect(() => {
    linkPhraseRef.current = Boolean(linkPhrase);
    if (!linkPhrase) return;
    const timer = window.setTimeout(() => void unlock(linkPhrase), reducedMotion ? 0 : 4200);
    return () => window.clearTimeout(timer);
  }, [linkPhrase, reducedMotion, unlock]);

  // Keyboard, wheel and swipe navigation.
  useEffect(() => {
    const s = state.current;
    let wheelSum = 0, wheelLock = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if (event.key === "Escape") { event.preventDefault(); exit({ kind: "close" }); return; }
      if (["ArrowRight", "ArrowDown", "PageDown"].includes(event.key)) { event.preventDefault(); go(s.index + 1); return; }
      if (["ArrowLeft", "ArrowUp", "PageUp"].includes(event.key)) { event.preventDefault(); go(s.index - 1); return; }
      if (event.key === "Home") { go(0); return; }
      if (event.key === "End") { go(last); return; }
      if (event.key === "Enter") {
        const phrase = s.typed;
        s.typed = "";
        if (phrase.trim()) {
          event.preventDefault();
          void unlock(phrase);
        }
        return;
      }
      if (event.key === " " && s.typed) event.preventDefault();
      if (event.key.length === 1 && !event.metaKey && !event.ctrlKey) s.typed += event.key;
      if (event.key === "Backspace") s.typed = s.typed.slice(0, -1);
    };
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element) {
        const scroll = event.target.closest<HTMLElement>(".fl-scroll");
        if (scroll && (scroll.scrollHeight > scroll.clientHeight || scroll.scrollWidth > scroll.clientWidth)) return;
      }
      if (event.cancelable) event.preventDefault();
      const now = performance.now();
      if (now < wheelLock) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      wheelSum += delta * (event.deltaMode === 1 ? 16 : 1);
      if (Math.abs(wheelSum) > 70) {
        go(s.index + Math.sign(wheelSum));
        wheelSum = 0;
        wheelLock = now + 850;
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("wheel", onWheel, { passive: false, capture: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", onWheel, { capture: true });
    };
  }, [exit, go, last, unlock]);

  const swipe = useRef<{ x: number; y: number } | null>(null);
  const onStagePointer = (event: ReactPointerEvent) => {
    const s = state.current;
    s.screenPointer = { x: event.clientX, y: event.clientY };
    s.lastMove = performance.now();
    if (!layout) return;
    const { photo } = layout;
    const x = (event.clientX - photo.x) / photo.width;
    const y = (event.clientY - photo.y) / photo.height;
    if (x > -0.08 && x < 1.08 && y > -0.08 && y < 1.08) {
      s.pointer.x = Math.max(0, Math.min(1, x));
      s.pointer.y = Math.max(0, Math.min(1, y));
    } else s.lastMove = -Infinity;
  };

  const chapter = index > 0 ? chapters[index - 1] : null;
  const finale = index === last;
  const staticArrival = reducedMotion || grainFailed;
  const showEngine = index > 0 && (developed || staticArrival) && engineReady && !engineFailed && !keepsake;
  const panelTop = layout && !layout.wide ? layout.photo.y + layout.photo.height + 16 : undefined;
  const photoStyle = layout ? { left: layout.photo.x, top: layout.photo.y, width: layout.photo.width, height: layout.photo.height } : undefined;

  return (
    <dialog ref={dialog} tabIndex={-1} aria-label={`${BRAND.name} introduction`} className="fl-root" onCancel={(event) => { event.preventDefault(); exit({ kind: "close" }); }}
      onPointerMove={onStagePointer} onPointerDown={(event) => {
        onStagePointer(event);
        swipe.current = { x: event.clientX, y: event.clientY };
        if (phraseOpen && event.target instanceof Element && !event.target.closest(".fl-phrase, .fl-mark-press")) setPhraseOpen(false);
      }}
      onPointerUp={(event) => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || event.pointerType !== "touch" || !layout) return;
        const dx = event.clientX - start.x, dy = event.clientY - start.y;
        const onPhoto = event.clientY > layout.photo.y && event.clientY < layout.photo.y + layout.photo.height;
        const target = event.target instanceof Element ? event.target : null;
        if (target?.closest("button, input, .fl-rail") || (onPhoto && index > 0)) return;
        const panel = target?.closest(".fl-panel");
        if (panel && panel.scrollHeight > panel.clientHeight && Math.abs(dy) >= Math.abs(dx)) return;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 60) go(index + ((Math.abs(dx) > Math.abs(dy) ? -dx : -dy) > 0 ? 1 : -1));
      }}>
      <div className="fl-grain-bg" aria-hidden />
      <canvas ref={grainCanvas} className="fl-grains" data-testid="first-light-grains" aria-hidden style={{ opacity: showEngine || reducedMotion || keepsakeStage === "photo" ? 0 : 1 }} />

      <div className="fl-photo" style={photoStyle} data-visible={showEngine || (index > 0 && engineFailed && !keepsake) || undefined}
        onClick={() => { if (chapter?.id === "effects") state.current.effectStep++; }}>
        <canvas ref={engineCanvas} className="fl-engine" hidden={engineFailed} data-testid="first-light-engine" aria-label="The sample photograph, rendered live" />
        {engineFailed && <img src={PHOTO} alt="The sample photograph" />}
        {caption && showEngine && <span className="fl-caption" key={caption}>{caption}</span>}
        {showEngine && chapter && ["light", "color", "grade"].includes(chapter.id) && <canvas ref={histogram} className="fl-histogram" width={176} height={56} aria-hidden />}
        {showEngine && !reducedMotion && <span className="fl-live" aria-hidden><i />Live · {fps || "—"} fps</span>}
      </div>

      <header className="fl-top">
        <span className="fl-brand"><SilvergrainMark size={22} /><span className="brand-wordmark">{BRAND.name}</span></span>
        <span className="fl-top-actions">
          <button type="button" className="fl-ghost" onClick={() => exit({ kind: "close" })}>Skip</button>
        </span>
      </header>

      {index === 0 && keepsakeStage === "none" && !keepsake && (
        <section className="fl-arrival" aria-live="polite">
          <h1 className={staticArrival ? "fl-static-wordmark" : "fl-sr"}>{BRAND.name}</h1>
          <p className="fl-tagline" data-shown={!developed || staticArrival || undefined}>{BRAND.tagline}</p>
          <button type="button" className="fl-develop" onClick={() => go(1)}>
            <span>Develop the photograph</span>
            <small>scroll · swipe · →</small>
          </button>
        </section>
      )}

      {chapter && keepsakeStage === "none" && !keepsake && (
        <section className="fl-panel fl-scroll" data-finale={finale || undefined} style={{ top: panelTop }} key={chapter.id} aria-live="polite">
          <p className="fl-kicker"><span>{chapter.number}</span>{chapter.label}</p>
          <h2 className="fl-title">{chapter.title}</h2>
          <p className="fl-body">{engineFailed && finale ? "The still photograph is shown on this device. Live preview needs WebGL." : chapter.body}</p>
          {!finale && <p className="fl-gesture"><span className="fl-gesture-dot" aria-hidden />{chapter.gesture}</p>}
          {readouts.length > 0 && !finale && (
            <dl className="fl-readouts">
              {readouts.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
            </dl>
          )}
          {finale && !engineFailed && (
            <dl className="fl-proof" data-testid="first-light-proof">
              <div><dt>Frames rendered live</dt><dd>{stats.frames.toLocaleString()}</dd></div>
              <div><dt>Megapixels processed</dt><dd>{stats.megapixels.toLocaleString(undefined, { maximumFractionDigits: stats.megapixels < 1 ? 2 : 0 })}</dd></div>
              <div><dt>Passes in the render graph</dt><dd>{RENDER_PASSES}</dd></div>
              <div><dt>Network requests while you explored</dt><dd>{stats.requests}</dd></div>
            </dl>
          )}
          <ul className="fl-capabilities fl-scroll">{chapter.capabilities.map((item) => <li key={item}>{item}</li>)}</ul>
          {finale ? (
            <div className="fl-cta">
              <button type="button" className="fl-primary" onClick={() => exit({ kind: "open" })}>Open a photograph</button>
              <button type="button" className="fl-secondary" onClick={() => exit({ kind: "sample" })}>Edit this one</button>
            </div>
          ) : chapter.destination && (
            <button type="button" className="fl-try" onClick={() => exit({ kind: "sample", destination: chapter.destination })}>Try {chapter.label.toLowerCase()} on this photo →</button>
          )}
        </section>
      )}

      {keepsakePhotoUrl && keepsakeStage === "photo" && (
        <img className="fl-keepsake-photo" src={keepsakePhotoUrl} alt="" />
      )}
      {keepsake && keepsakeStage === "photo" && (
        <section className="fl-keepsake" data-photo={keepsakePhotoUrl ? "" : undefined} aria-live="polite">
          {keepsake.lines.map((line, i) => <p key={i} style={{ animationDelay: `${0.4 + i * 0.5}s` }}>{line}</p>)}
          {keepsake.closing && <p className="fl-keepsake-closing" style={{ animationDelay: `${0.6 + keepsake.lines.length * 0.5}s` }}>{keepsake.closing}</p>}
          <button type="button" className="fl-secondary" onClick={() => exit({ kind: "close" })}>Keep it</button>
        </section>
      )}

      {keepsakeStage === "none" && !keepsake && (
        <nav ref={rail} className="fl-rail fl-scroll" aria-label="Introduction chapters">
          <button type="button" aria-current={index === 0 ? "step" : undefined} onClick={() => go(0)}><span>00</span>{BRAND.name}</button>
          {chapters.map((item, i) => (
            <button type="button" key={item.id} aria-current={index === i + 1 ? "step" : undefined} onClick={() => go(i + 1)}><span>{item.number}</span>{item.label}</button>
          ))}
        </nav>
      )}

      {/* Long-pressing the mark opens a quiet field, for keyboards that are not there. */}
      <button type="button" className="fl-mark-press" aria-hidden tabIndex={-1}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (!event.isPrimary || event.button !== 0) return;
          event.preventDefault();
          cancelMarkHold();
          markStart.current = performance.now();
          markTimer.current = window.setTimeout(() => setPhraseOpen(true), MARK_HOLD_MS);
        }}
        onPointerUp={(event) => {
          const held = markStart.current !== null && performance.now() - markStart.current >= MARK_HOLD_MS;
          cancelMarkHold();
          if (!held) return;
          event.preventDefault();
          flushSync(() => setPhraseOpen(true));
          phraseInput.current?.focus({ preventScroll: true });
        }}
        onPointerCancel={cancelMarkHold} onPointerLeave={cancelMarkHold}
        onClick={() => phraseInput.current?.focus({ preventScroll: true })} />
      {phraseOpen && (
        <form className="fl-phrase" onSubmit={(event) => { event.preventDefault(); const input = event.currentTarget.elements.namedItem("phrase") as HTMLInputElement; void unlock(input.value).then((ok) => { if (!ok) input.value = ""; }); }}>
          <input ref={phraseInput} type="password" name="phrase" autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Passphrase" />
        </form>
      )}
    </dialog>
  );
}
