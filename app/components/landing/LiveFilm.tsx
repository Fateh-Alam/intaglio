"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../../editor/pageTypes";
import { IntaglioRenderer } from "../../editor/render/IntaglioRenderer";
import { markPhotoTexture } from "../../editor/render/sourceTexture";
import type { EditorSettings } from "../../types/editor";
import { buildChapters, STOCKS, type Pointer, type Readout } from "../../editor/onboarding/chapters";
import { GrainField, type Rect } from "../../editor/onboarding/grainField";
import { SilvergrainWordmark } from "../brand/SilvergrainMark";
import stamp from "../brand/edgeprint.json";
import { useAppLinks } from "../../lib/useAppLinks";
import { BRAND } from "../../lib/brand";
import { EFFECTS } from "../../editor/effects/catalog";

const PHOTO = "/demo.jpg";
const GRAINS = 38_000;
/** Scroll segments before the chapters: the wordmark, then development. */
const LEAD = 2;

/** How far scrolling through a chapter advances its choreography, in seconds. */
const SCRUB: Record<string, number> = { film: STOCKS.length * 1.7, effects: 16 * 1.9, light: 11, color: 13, grade: 18, masks: 14, optics: 14, geometry: 12, studio: 6, deliver: 6 };

interface Layout { photo: Rect; word: Rect; width: number; height: number }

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
  const links = useAppLinks();
  const invalidate = useRef<(() => void) | null>(null);
  const chapters = useMemo(() => buildChapters({ studio: true }), []);
  const total = LEAD + chapters.length;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const photo = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const rail = useRef<HTMLElement>(null);
  const grainCanvas = useRef<HTMLCanvasElement>(null);
  const engineCanvas = useRef<HTMLCanvasElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [segment, setSegment] = useState(0);
  const [readouts, setReadouts] = useState<Readout[]>([]);
  const [caption, setCaption] = useState<string>();
  const [stats, setStats] = useState({ frames: 0, megapixels: 0, fps: 0 });
  const [engineReady, setEngineReady] = useState(false);
  const [canDevelop, setCanDevelop] = useState(false);
  const [engineFailed, setEngineFailed] = useState(false);
  const [exposure, setExposure] = useState(0);
  const live = useRef({ progress: 0, pointer: { x: 0.5, y: 0.5, live: false } as Pointer, lastMove: -Infinity, screen: { x: -9999, y: -9999 }, displayed: {} as Partial<EditorSettings>, frames: 0, pixels: 0 });

  useEffect(() => {
    const frame = stage.current!, image = photo.current!, name = title.current!;
    const measure = () => {
      const screen = frame.getBoundingClientRect();
      const relative = (node: HTMLElement): Rect => {
        const r = node.getBoundingClientRect();
        return { x: r.left - screen.left, y: r.top - screen.top, width: r.width, height: r.height };
      };
      setLayout({ width: screen.width, height: screen.height, photo: relative(image), word: relative(name) });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(image);
    observer.observe(name);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const element = section.current!, frame = stage.current!;
      const travel = Math.max(1, element.offsetHeight - frame.offsetHeight);
      const top = parseFloat(getComputedStyle(frame).top);
      const progress = clamp01((top - element.getBoundingClientRect().top) / travel);
      if (progress !== live.current.progress) {
        live.current.progress = progress;
        invalidate.current?.();
      }
      const next = Math.min(total - 1, Math.floor(live.current.progress * total));
      setSegment((current) => current === next ? current : next);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [total]);

  useEffect(() => {
    const strip = rail.current;
    const selected = strip?.querySelector<HTMLElement>("[aria-current]");
    if (!strip || !selected || strip.scrollWidth <= strip.clientWidth) return;
    const offset = selected.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    if (offset < 0 || offset + selected.offsetWidth > strip.clientWidth) {
      strip.scrollLeft += offset - (strip.clientWidth - selected.offsetWidth) / 2;
    }
  }, [segment]);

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
    let remaining = 0;
    let fallback = false;
    let lastUi = 0, fpsFrames = 0, fpsSince = performance.now();
    const started = performance.now();
    setEngineReady(false);
    setEngineFailed(false);
    setCanDevelop(false);

    if (!reduced) {
      try {
        grains = new GrainField(grainCanvas.current!, Math.round(Math.min(GRAINS, (layout.width * layout.height) / 16)));
        grains.resize(layout.width, layout.height, ratio);
        grains.scatter();
      } catch { grains = null; }
    }

    const image = new Image();
    image.decoding = "async";
    image.onerror = () => { if (!disposed) setEngineFailed(true); };
    image.onload = () => {
      if (disposed) return;
      if (grains) {
        grains.setPhoto(image, layout.photo);
        grains.setWordmark(layout.word);
        setCanDevelop(true);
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
        invalidate.current?.();
      } catch { setEngineFailed(true); }
    };

    image.src = PHOTO;

    // A chapter is scrubbed by the visitor. Let the grade settle, then
    // stop drawing until a new scroll or pointer input changes the proof.
    const tick = () => {
      frame = 0;
      if (disposed || fallback) return;
      const now = performance.now();
      const scaled = s.progress * total;
      if (scaled < 1 || scaled >= total) return;
      const live = now - s.lastMove < 2400;
      if (live !== s.pointer.live) remaining = reduced ? 1 : 60;
      s.pointer.live = live;
      remaining--;
      if ((grains && scaled < LEAD) || live || remaining > 0) frame = requestAnimationFrame(tick);

      if (grains) {
        const u = grains.uniforms;
        u.uTime.value = (now - started) / 1000;
        u.uWord.value = 1;
        u.uDevelop.value = ease((scaled - 1) / 0.95);
        u.uPointer.value.set(s.screen.x, s.screen.y);
        u.uPush.value += ((now - s.lastMove < 600 ? 1 : 0) - u.uPush.value) * 0.08;
        if (scaled >= 1 && scaled < LEAD) grains.render();
      }

      // The engine only works once the photograph has developed.
      if (remaining >= 0 && renderer && engine && texture && scaled > LEAD - 0.4 && scaled < total) {
        const index = Math.min(chapters.length - 1, Math.max(0, Math.floor(scaled - LEAD)));
        const chapter = chapters[index];
        const local = clamp01(scaled - LEAD - index);
        const t = local * (SCRUB[chapter.id] ?? 10);
        const target = scaled < LEAD ? { settings: {}, readouts: [] } : chapter.frame(t, s.pointer);
        s.displayed = reduced || remaining === 0 ? target.settings : approach(s.displayed, target.settings, s.pointer.live ? 0.22 : 0.16);
        try {
          engine.render({ renderer, sourceTexture: texture, settings: { ...DEFAULT_SETTINGS, ...s.displayed } as EditorSettings, target: null, width: renderer.domElement.width, height: renderer.domElement.height });
        } catch {
          fallback = true;
          setEngineFailed(true);
          setCanDevelop(false);
          return;
        }
        s.frames++;
        s.pixels += renderer.domElement.width * renderer.domElement.height;
        fpsFrames++;
        if (remaining === 0 || now - lastUi > 120) {
          lastUi = now;
          setReadouts(scaled < LEAD ? [] : target.readouts);
          setCaption("caption" in target ? target.caption : undefined);
          if (remaining === 0 || now - fpsSince > 800) {
            setStats({ frames: s.frames, megapixels: s.pixels / 1e6, fps: now - fpsSince < 400 ? 0 : Math.round((fpsFrames * 1000) / (now - fpsSince)) });
            fpsFrames = 0; fpsSince = now;
          }
        }
      }
    };
    invalidate.current = () => {
      if (disposed || fallback || s.progress * total < 1 || s.progress >= 1) return;
      remaining = reduced ? 1 : 60;
      if (frame) return;
      fpsSince = performance.now();
      fpsFrames = 0;
      frame = requestAnimationFrame(tick);
    };
    invalidate.current();
    return () => {
      disposed = true;
      invalidate.current = null;
      cancelAnimationFrame(frame);
      grains?.dispose();
      engine?.dispose();
      texture?.dispose();
      renderer?.dispose();
    };
  }, [layout, chapters, total]);

  const onPointer = (event: React.PointerEvent) => {
    const s = live.current;
    const bounds = stage.current!.getBoundingClientRect();
    s.screen = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    if (!layout) return;
    const x = (s.screen.x - layout.photo.x) / layout.photo.width;
    const y = (s.screen.y - layout.photo.y) / layout.photo.height;
    if (x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05) {
      s.pointer.x = clamp01(x);
      s.pointer.y = clamp01(y);
      s.lastMove = performance.now();
      invalidate.current?.();
    } else if (s.lastMove !== -Infinity) {
      s.lastMove = -Infinity;
      invalidate.current?.();
    }
  };

  const jump = (target: number) => {
    const element = section.current;
    if (!element) return;
    const frame = stage.current!;
    const travel = element.offsetHeight - frame.offsetHeight;
    const start = window.scrollY + element.getBoundingClientRect().top - parseFloat(getComputedStyle(frame).top);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: start + ((target + 0.15) / total) * travel, behavior: reduced ? "instant" : "smooth" });
  };

  const chapterIndex = segment - LEAD;
  const chapter = chapterIndex >= 0 ? chapters[chapterIndex] : null;
  const developed = segment >= LEAD;
  const developing = segment === 1 && canDevelop;
  const showEngine = developed && engineReady && !engineFailed;
  const finale = chapter?.id === "deliver";

  return (
    <section ref={section} className="sg-film" style={{ height: `${total * 100}vh` }} aria-label="Silvergrain, shown on its own engine" onPointerMove={onPointer}>
      <div ref={stage} className="sg-film-stage">
        <div className="sg-film-layout">
          <figure className="sg-film-carrier">
            <div ref={photo} className="sg-film-photo" data-visible="" data-developing={developing || undefined}>
              {/* The actual engine input doubles as the first paint and the WebGL fallback. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={PHOTO} width={2000} height={2500} fetchPriority="high" alt="A dark green Firebird parked against a pale wall" />
              <canvas ref={engineCanvas} hidden={!showEngine} aria-label="The sample photograph, rendered live as you scroll" />
              {segment === 0 && <svg key={exposure} className="sg-film-shutter" data-negative={exposure % 2 === 1 || undefined} viewBox="0 0 100 125" preserveAspectRatio="none" aria-hidden="true">
                <g className="sg-film-aperture"><g transform="translate(3 16) scale(.94)">
                  <path d={`M-900 -900H1000V1000H-900Z${stamp.mark}`} fill="#151311" fillRule="evenodd" />
                  <path d={stamp.mark} fill="none" stroke="#c08a6b" strokeWidth=".36" />
                </g></g>
              </svg>}
              {caption && showEngine && <span className="sg-film-caption" key={caption}>{caption}</span>}
            </div>
            <figcaption><span>{chapter ? `${chapter.number} / ${chapter.label}` : "00 / Original"}</span>
              {segment === 0 && <button type="button" className="sg-film-replay" onClick={() => setExposure(n => n + 1)}>
                <span className="sg-die-holder" key={exposure}><span className="sg-die" /></span>
                <span className="sg-replay-label"><span aria-hidden>↺</span> Replay exposure</span>
                <span className="sg-replay-static">{exposure % 2 === 1 ? "View photograph" : "View SG negative"}</span>
              </button>}
              <span>{showEngine && stats.fps ? `${stats.fps} fps` : "4 × 5"}</span>
            </figcaption>
          </figure>
          <div className="sg-film-copy">
            <div className="sg-film-hero" data-hidden={segment > 0 || undefined} inert={segment > 0}>
              <h1 ref={title}><SilvergrainWordmark className="sg-opening-word" /><span className="sr-only"> — {BRAND.descriptor}</span></h1>
              <p className="sg-film-tagline">{BRAND.tagline}</p>
              <p className="sg-film-lede">A private darkroom in your browser and <a className="sg-text-link" href="#mac">on Mac</a>. Explore {STOCKS.length} film stocks and {EFFECTS.length} effects. Shape light and colour one mask at a time.</p>
              <div className="sg-film-cta">
                <a className="sg-button sg-button-primary" href={links.editor}>Open the darkroom <span aria-hidden>↗</span></a>
                <a className="sg-button" href={links.editor + (links.editor.includes("?") ? "&" : "?") + "sample=1"}>Edit our sample</a>
              </div>
              <button type="button" className="sg-film-cue" onClick={() => jump(1)}>Scroll to develop <span aria-hidden>↓</span></button>
            </div>

            <div className="sg-film-develop" data-shown={segment === 1 || undefined} aria-hidden={segment !== 1}>
              <p className="sg-kicker">Development</p>
              <h2>Every grain finds its place.</h2>
              <p>{engineFailed ? "This device is showing the original photograph. Live previews need WebGL." : "Watch the image emerge like a print in the tray. Scroll to change the grade, or use the chapter buttons to jump ahead."}</p>
            </div>

            {chapter && (
              <div className={`sg-film-panel ${finale ? "sg-film-finale" : ""}`} key={chapter.id}>
                <p className="sg-kicker"><span>{chapter.number}</span>{chapter.label}{chapter.id === "studio" ? " · Mac" : ""}</p>
                <h2>{chapter.title}</h2>
                <p className="sg-film-body">{engineFailed ? "This device is showing the original photograph. The live darkroom preview needs WebGL." : chapter.body}</p>
                {readouts.length > 0 && !engineFailed && !finale && (
                  <dl className="sg-readouts">{readouts.map((item) => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
                )}
                {finale && !engineFailed && (
                  <dl className="sg-readouts sg-proof">
                    <div><dt>Frames rendered while you scrolled</dt><dd>{stats.frames.toLocaleString()}</dd></div>
                    <div><dt>Megapixels processed</dt><dd>{Math.round(stats.megapixels).toLocaleString()}</dd></div>
                  </dl>
                )}
                <ul className="sg-chips">{chapter.capabilities.map((item) => <li key={item}>{item}</li>)}</ul>
                {finale ? <a className="sg-film-gesture sg-text-link" href="#press">Explore Recipe Press ↓</a>
                  : chapter.id === "studio" ? <a className="sg-film-gesture sg-text-link" href="#mac">Silvergrain for Mac ↓</a>
                  : !engineFailed && <p className="sg-film-gesture">{chapter.gesture}</p>}
              </div>
            )}
          </div>
        </div>
        <canvas ref={grainCanvas} className="sg-film-grains" aria-hidden data-active={developing || undefined} />
        <nav ref={rail} className="sg-film-rail" aria-label="Film chapters" onKeyDown={event => {
          if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
          const index = buttons.indexOf(event.target as HTMLButtonElement);
          if (index < 0) return;
          event.preventDefault();
          const target = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1
            : Math.max(0, Math.min(buttons.length - 1, index + (event.key === "ArrowLeft" ? -1 : 1)));
          buttons[target].focus({ preventScroll: true });
          jump(target === 0 ? 0 : target + LEAD - 1);
        }}>
          <button type="button" aria-current={segment < LEAD ? "step" : undefined} onClick={() => jump(0)}><span>00</span>Develop</button>
          {chapters.map((item, i) => (
            <button type="button" key={item.id} aria-current={segment === LEAD + i ? "step" : undefined} onClick={() => jump(LEAD + i)}><span>{item.number}</span>{item.label}</button>
          ))}
        </nav>
      </div>
    </section>
  );
}
