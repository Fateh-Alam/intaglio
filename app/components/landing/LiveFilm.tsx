"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../../editor/pageTypes";
import { IntaglioRenderer } from "../../editor/render/IntaglioRenderer";
import { markPhotoTexture } from "../../editor/render/sourceTexture";
import type { EditorSettings } from "../../types/editor";
import { buildChapters, STOCKS, type Pointer, type Readout } from "../../editor/onboarding/chapters";
import { GrainField, type Rect } from "../../editor/onboarding/grainField";
import { BRAND } from "../../lib/brand";
import { EFFECTS } from "../../editor/effects/catalog";

const PHOTO = "/demo.jpg";
const ASPECT = 2000 / 2500;
const GRAINS = 38_000;
/** Scroll segments before the chapters: the wordmark, then development. */
const LEAD = 2;

/** How far scrolling through a chapter advances its choreography, in seconds. */
const SCRUB: Record<string, number> = { film: STOCKS.length * 1.7, effects: 16 * 1.9, light: 11, color: 13, grade: 18, masks: 14, optics: 14, geometry: 12, studio: 6, deliver: 6 };

interface Layout { photo: Rect; word: Rect; wide: boolean; width: number; height: number }

function layoutFor(width: number, height: number): Layout {
  const wide = width >= 960;
  if (wide) {
    const top = 84, bottom = 64;
    const h = Math.min(height - top - bottom, (width * 0.52 - 64) / ASPECT);
    const w = h * ASPECT;
    return { photo: { x: width * 0.52 - w, y: top + (height - top - bottom - h) / 2, width: w, height: h }, word: { x: width * 0.08, y: height * 0.26, width: width * 0.84, height: Math.min(260, height * 0.26) }, wide, width, height };
  }
  const h = Math.min(height * 0.5, (width - 32) / ASPECT);
  const w = h * ASPECT;
  return { photo: { x: (width - w) / 2, y: 72, width: w, height: h }, word: { x: 16, y: height * 0.24, width: width - 32, height: Math.min(150, height * 0.18) }, wide, width, height };
}

function approach(current: Partial<EditorSettings>, target: Partial<EditorSettings>, alpha: number): Partial<EditorSettings> {
  const fallback = DEFAULT_SETTINGS as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(current), ...Object.keys(target)])) {
    out[key] = glide(key in current ? (current as Record<string, unknown>)[key] : fallback[key], key in target ? (target as Record<string, unknown>)[key] : fallback[key], alpha);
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
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item) => item && typeof item === "object" && "x" in item && "y" in item && !("id" in item))) return a.map((item, index) => glide(item, b[index], alpha));
  return b;
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const ease = (t: number) => { const k = clamp01(t); return k * k * (3 - 2 * k); };

/**
 * The landing page's centrepiece: silver grain gathers into the wordmark,
 * scrolling develops it into a photograph, and each chapter after that is
 * scrubbed by the scroll position on the real render engine.
 */
export function LiveFilm() {
  const chapters = useMemo(() => buildChapters({ studio: true }), []);
  const total = LEAD + chapters.length;
  const section = useRef<HTMLElement>(null);
  const grainCanvas = useRef<HTMLCanvasElement>(null);
  const engineCanvas = useRef<HTMLCanvasElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [segment, setSegment] = useState(0);
  const [readouts, setReadouts] = useState<Readout[]>([]);
  const [caption, setCaption] = useState<string>();
  const [stats, setStats] = useState({ frames: 0, megapixels: 0, fps: 0 });
  const [engineReady, setEngineReady] = useState(false);
  const [engineFailed, setEngineFailed] = useState(false);
  const live = useRef({ progress: 0, pointer: { x: 0.5, y: 0.5, live: false } as Pointer, lastMove: -Infinity, screen: { x: -9999, y: -9999 }, displayed: {} as Partial<EditorSettings>, frames: 0, pixels: 0 });

  useEffect(() => {
    const update = () => setLayout(layoutFor(window.innerWidth, window.innerHeight));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  // Scroll position through the film, 0..1.
  useEffect(() => {
    const onScroll = () => {
      const element = section.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      const travel = box.height - window.innerHeight;
      live.current.progress = clamp01(-box.top / Math.max(1, travel));
      const next = Math.min(total - 1, Math.floor(live.current.progress * total));
      setSegment((current) => (current === next ? current : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [total]);

  useEffect(() => {
    if (!layout) return;
    const s = live.current;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let grains: GrainField | null = null;
    let renderer: THREE.WebGLRenderer | null = null;
    let engine: IntaglioRenderer | null = null;
    let texture: THREE.Texture | null = null;
    let disposed = false;
    let frame = 0;
    let lastUi = 0, fpsFrames = 0, fpsSince = performance.now();
    const started = performance.now();

    try {
      // Fewer grains on small screens keeps phones fast and the hero legible.
      grains = new GrainField(grainCanvas.current!, Math.round(Math.min(GRAINS, (layout.width * layout.height) / 16)));
      grains.resize(layout.width, layout.height, ratio);
      grains.scatter();
    } catch { grains = null; }

    const image = new Image();
    image.decoding = "async";
    image.src = PHOTO;
    image.onload = async () => {
      if (disposed) return;
      if (grains) {
        grains.setPhoto(image, layout.photo);
        const family = getComputedStyle(document.documentElement).getPropertyValue("--font-brand-serif").trim() || "Georgia";
        try { await document.fonts.load(`300 120px ${family}`); } catch { /* fallback face */ }
        grains.setWords([BRAND.name], family, layout.word, 300);
      }
      try {
        const canvas = engineCanvas.current!;
        const scale = Math.min(ratio, 1.5, 1400 / Math.max(layout.photo.width, layout.photo.height));
        canvas.width = Math.round(layout.photo.width * scale);
        canvas.height = Math.round(layout.photo.height * scale);
        renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: false });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.setSize(canvas.width, canvas.height, false);
        texture = markPhotoTexture(new THREE.Texture(image));
        texture.needsUpdate = true;
        engine = new IntaglioRenderer();
        setEngineReady(true);
      } catch { setEngineFailed(true); }
    };

    const tick = () => {
      if (disposed) return;
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      const scaled = s.progress * total;
      s.pointer.live = now - s.lastMove < 2400;

      if (grains) {
        const u = grains.uniforms;
        u.uTime.value = (now - started) / 1000;
        u.uWord.value = reduced ? 1 : ease(((now - started) / 1000 - 0.6) / 2.4);
        u.uDevelop.value = ease((scaled - 0.55) / 1.25);
        u.uPointer.value.set(s.screen.x, s.screen.y);
        u.uPush.value += ((now - s.lastMove < 600 ? 1 : 0) - u.uPush.value) * 0.08;
        if (scaled < LEAD + 0.2) grains.render();
      }

      // The engine only works once the photograph has developed.
      if (renderer && engine && texture && scaled > LEAD - 0.4) {
        const index = Math.min(chapters.length - 1, Math.max(0, Math.floor(scaled - LEAD)));
        const chapter = chapters[index];
        const local = clamp01(scaled - LEAD - index);
        const t = local * (SCRUB[chapter.id] ?? 10);
        const target = scaled < LEAD ? { settings: {}, readouts: [] } : chapter.frame(t, s.pointer);
        s.displayed = approach(s.displayed, target.settings, s.pointer.live ? 0.22 : 0.16);
        engine.render({ renderer, sourceTexture: texture, settings: { ...DEFAULT_SETTINGS, ...s.displayed } as EditorSettings, target: null, width: renderer.domElement.width, height: renderer.domElement.height });
        s.frames++;
        s.pixels += renderer.domElement.width * renderer.domElement.height;
        fpsFrames++;
        if (now - lastUi > 120) {
          lastUi = now;
          setReadouts(scaled < LEAD ? [] : target.readouts);
          setCaption("caption" in target ? target.caption : undefined);
          if (now - fpsSince > 800) {
            setStats({ frames: s.frames, megapixels: s.pixels / 1e6, fps: Math.round((fpsFrames * 1000) / (now - fpsSince)) });
            fpsFrames = 0; fpsSince = now;
          }
        }
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      grains?.dispose();
      texture?.dispose();
      renderer?.dispose();
    };
  }, [layout, chapters, total]);

  const onPointer = (event: React.PointerEvent) => {
    const s = live.current;
    s.screen = { x: event.clientX, y: event.clientY };
    s.lastMove = performance.now();
    if (!layout) return;
    const x = (event.clientX - layout.photo.x) / layout.photo.width;
    const y = (event.clientY - layout.photo.y) / layout.photo.height;
    if (x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05) { s.pointer.x = clamp01(x); s.pointer.y = clamp01(y); }
    else s.lastMove = Math.min(s.lastMove, performance.now() - 2400);
  };

  const jump = (target: number) => {
    const element = section.current;
    if (!element) return;
    const travel = element.offsetHeight - window.innerHeight;
    window.scrollTo({ top: element.offsetTop + ((target + 0.15) / total) * travel, behavior: "smooth" });
  };

  const chapterIndex = segment - LEAD;
  const chapter = chapterIndex >= 0 ? chapters[chapterIndex] : null;
  const developed = segment >= LEAD;
  const photoStyle = layout ? { left: layout.photo.x, top: layout.photo.y, width: layout.photo.width, height: layout.photo.height } : undefined;
  const finale = chapter?.id === "deliver";

  return (
    <section ref={section} className="sg-film" style={{ height: `${total * 100}vh` }} aria-label="Silvergrain, shown on its own engine" onPointerMove={onPointer}>
      <div className="sg-film-stage">
        <canvas ref={grainCanvas} className="sg-film-grains" aria-hidden style={{ opacity: developed && engineReady ? 0 : 1 }} />
        <div className="sg-film-photo" style={photoStyle} data-visible={(developed && (engineReady || engineFailed)) || undefined}>
          {engineFailed ? <img src={PHOTO} alt="A dark green Firebird against a pale wall" /> : <canvas ref={engineCanvas} aria-label="The sample photograph, rendered live as you scroll" />}
          {caption && <span className="sg-film-caption" key={caption}>{caption}</span>}
          <span className="sg-film-live" aria-hidden><i />Live on your device · {stats.fps || "—"} fps</span>
        </div>

        <div className="sg-film-hero" data-hidden={segment > 0 || undefined}>
          <h1 className="sg-sr">{BRAND.name}: {BRAND.descriptor}</h1>
          <p className="sg-film-tagline">{BRAND.tagline}</p>
          <p className="sg-film-lede">A darkroom that develops every photograph on your own device. Pro color, masks, {STOCKS.length} film stocks and {EFFECTS.length} creative effects, with nothing uploaded and no AI.</p>
          <div className="sg-film-cta">
            <a className="sg-button sg-button-primary" href="/editor">Open the darkroom</a>
            <a className="sg-button" href="/editor?sample=1">Edit our sample</a>
          </div>
          <p className="sg-film-cue" aria-hidden><span />Scroll to develop</p>
        </div>

        <div className="sg-film-develop" data-shown={segment === 1 || undefined} aria-hidden={segment !== 1}>
          <p className="sg-kicker">Development</p>
          <h2>Every grain finds its place.</h2>
          <p>Dark tones arrive first, the way a print comes up in the tray. From here on, your scroll is the slider and the photograph is rendered live.</p>
        </div>

        {chapter && (
          <div className={`sg-film-panel ${finale ? "sg-film-finale" : ""}`} key={chapter.id}>
            <p className="sg-kicker"><span>{chapter.number}</span>{chapter.label}{chapter.id === "studio" ? " · Mac" : ""}</p>
            <h2>{chapter.title}</h2>
            <p className="sg-film-body">{finale ? "Every frame on this page was rendered by the same engine that exports your photographs, here, on your graphics card. Nothing was uploaded." : chapter.body}</p>
            {readouts.length > 0 && !finale && (
              <dl className="sg-readouts">{readouts.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
            )}
            {finale && (
              <dl className="sg-readouts sg-proof">
                <div><dt>Frames rendered while you scrolled</dt><dd>{stats.frames.toLocaleString()}</dd></div>
                <div><dt>Megapixels processed</dt><dd>{Math.round(stats.megapixels).toLocaleString()}</dd></div>
              </dl>
            )}
            <ul className="sg-chips">{chapter.capabilities.map((item) => <li key={item}>{item}</li>)}</ul>
            {!finale && <p className="sg-film-gesture">{chapter.gesture.replace("Open Studio from the toolbar once you are in.", "Available in Silvergrain for Mac.")}</p>}
          </div>
        )}

        <nav className="sg-film-rail" aria-label="Film chapters">
          <button type="button" aria-current={segment < LEAD ? "step" : undefined} onClick={() => jump(0)}><span>00</span>Develop</button>
          {chapters.map((item, i) => (
            <button type="button" key={item.id} aria-current={segment === LEAD + i ? "step" : undefined} onClick={() => jump(LEAD + i)}><span>{item.number}</span>{item.label}</button>
          ))}
        </nav>
      </div>
    </section>
  );
}
