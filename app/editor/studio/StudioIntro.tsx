"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { isDesktopApp } from "../../lib/platform";
import { SpectralSurface } from "./SpectralSurface";
import { STUDIO_TOOLS, type StudioTool } from "./StudioPanel";
import { LESSONS } from "./lessons";
import { CHAPTERS, WALKTHROUGH, type Chapter, type SpectralMode } from "./onboarding";
import { filmFrameAfterScroll, filmScrollStep } from "./walkthroughInput";

function StudioDialog({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby={label} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="ui-root fixed m-auto max-h-[94dvh] w-[min(1050px,94vw)] overflow-y-auto rounded-[22px] border border-white/15 bg-[var(--ui-panel)] p-0 text-[var(--ui-text)] shadow-[0_30px_100px_#000b] backdrop:bg-black/75">
    <button type="button" aria-label="Close" onClick={onClose} className="ui-focus absolute right-3 top-3 z-10 grid size-9 place-content-center rounded-full border border-white/20 bg-black/40 hover:bg-black">
      <IconX size={17} />
    </button>
    {children}
  </dialog>;
}

const FRAMES = [{ id: null, label: "Etch" }, ...CHAPTERS] as const;
const FRAME_WIDTH = 116;
const HANDOFF_MS = 280;
const last = FRAMES.length - 1;
const clampFrame = (frame: number) => Math.max(0, Math.min(last, frame));

export function StudioIntro({ close, start }: { close: () => void; start: (chapter: Chapter, tool: StudioTool) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; frame: number; axis?: "x" | "y" } | null>(null);
  const surfaceDrag = useRef<{ x: number; y: number; frame: number; horizontal?: boolean } | null>(null);
  const wheel = useRef({ distance: 0, lastAt: -Infinity, advanced: false });
  const handoff = useRef<number | null>(null);
  const [closing, setClosing] = useState(false);
  const [position, setPosition] = useState(0);
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [tool, setTool] = useState<StudioTool>("motion");
  const [amount, setAmount] = useState(0.46);
  const [action, setAction] = useState(0);
  const frame = Math.round(position);
  const chapter = FRAMES[frame].id;
  const topic = chapter ? WALKTHROUGH[chapter] : undefined;
  const experiment = chapter === "create" ? LESSONS[tool] : undefined;
  const mode: SpectralMode = chapter === "create" ? tool : chapter ?? "arrival";

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    transport.current?.focus({ preventScroll: true });
    const advance = (event: WheelEvent) => {
      if (handoff.current !== null || surfaceDrag.current || drag.current || event.ctrlKey || event.metaKey) return;
      if (!element?.open) return;
      if (event.target instanceof Element && event.target.closest(".etch-walkthrough-notes[open]")) return;
      const sensitivity = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      if (event.cancelable) event.preventDefault();
      if (event.altKey) {
        setAmount((value) => Math.max(0, Math.min(1, value - event.deltaY * sensitivity * .0015)));
        return;
      }
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      const step = filmScrollStep(wheel.current, delta * sensitivity, performance.now());
      if (step !== 0) setPosition((value) => filmFrameAfterScroll(Math.round(value), step, last));
    };
    // Capture trackpad wheel events before WKWebView handles scroll or horizontal navigation.
    window.addEventListener("wheel", advance, { capture: true, passive: false });
    let closed = false;
    const fullscreen = isDesktopApp() ? import("@tauri-apps/api/window").then(async ({ getCurrentWindow }) => {
      const window = getCurrentWindow();
      const alreadyFullscreen = await window.isFullscreen();
      if (closed || alreadyFullscreen) return undefined;
      await window.setFullscreen(true);
      return window;
    }).catch(() => undefined) : Promise.resolve(undefined);
    return () => {
      closed = true;
      window.removeEventListener("wheel", advance, true);
      if (handoff.current !== null) window.clearTimeout(handoff.current);
      element?.close();
      void fullscreen.then((window) => window?.setFullscreen(false)).catch(() => undefined);
    };
  }, []);

  const exit = (destination: () => void) => {
    if (handoff.current !== null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      destination();
      return;
    }
    setClosing(true);
    handoff.current = window.setTimeout(destination, HANDOFF_MS);
  };

  const openFrame = () => {
    if (chapter) exit(() => start(chapter, tool));
    else setPosition(1);
  };

  const startSurfaceDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (closing || !event.isPrimary || event.button !== 0) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    if (frame === 0 || x < .10 || x > .90) surfaceDrag.current = { x: event.clientX, y: event.clientY, frame };
  };

  const moveSurfaceDrag = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = surfaceDrag.current;
    if (!gesture || !event.isPrimary) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (gesture.horizontal === undefined && Math.hypot(dx, dy) > 9) {
      gesture.horizontal = Math.abs(dx) > 1.18 * Math.abs(dy);
    }
    if (!gesture.horizontal) return;
    event.stopPropagation();
    setPosition(clampFrame(gesture.frame - dx / FRAME_WIDTH));
  };

  const endSurfaceDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return;
    const gesture = surfaceDrag.current;
    surfaceDrag.current = null;
    if (gesture?.horizontal) {
      const dx = event.clientX - gesture.x;
      setPosition(event.type === "pointerup" ? clampFrame(Math.round(gesture.frame - dx / FRAME_WIDTH)) : gesture.frame);
      transport.current?.focus({ preventScroll: true });
    }
  };

  const key = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (closing || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof Element && event.target.closest("button, a, summary, input, select, textarea, [contenteditable]")) return;
    if (event.key === "Enter") openFrame();
    else if (event.key === "ArrowRight") setPosition(clampFrame(frame + 1));
    else if (event.key === "ArrowLeft") setPosition(clampFrame(frame - 1));
    else if (event.key === "Home") setPosition(0);
    else if (event.key === "End") setPosition(last);
    else if (event.key === "ArrowUp") setAmount((value) => Math.min(1, value + 0.08));
    else if (event.key === "ArrowDown") setAmount((value) => Math.max(0, value - 0.08));
    else if (event.key === " ") setAction((value) => value + 1);
    else if (chapter === "create" && /^[1-3]$/.test(event.key)) setTool(STUDIO_TOOLS[Number(event.key) - 1].id);
    else return;
    event.preventDefault();
  };

  const dragFilm = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    if (!drag.current.axis && Math.hypot(dx, dy) > 7) drag.current.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    if (drag.current.axis === "x") setPosition(clampFrame(drag.current.frame - dx / FRAME_WIDTH));
    if (drag.current.axis === "y") setPull(Math.max(-104, Math.min(0, dy)));
  };

  const releaseFilm = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    const axis = gesture?.axis;
    drag.current = null;
    setDragging(false);
    setPull(0);
    if (axis === "y" && gesture && event.clientY - gesture.y < -54) return openFrame();
    if (!axis) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const mark = Math.floor((event.clientX - bounds.left) / (bounds.width / FRAMES.length));
      return setPosition(clampFrame(mark));
    }
    setPosition(frame);
  };

  return (
    <dialog ref={dialog} aria-labelledby="etch-intro-title" onKeyDown={key}
      onCancel={(event) => { event.preventDefault(); exit(close); }}
      data-closing={closing || undefined} data-arrival={!chapter || undefined}
      className="etch-walkthrough ui-root fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#050403] p-0 text-[#eee2d0] backdrop:bg-[#050403]">
      <div className="absolute inset-0 cursor-crosshair"
        onPointerDownCapture={startSurfaceDrag} onPointerMoveCapture={moveSurfaceDrag}
        onPointerUpCapture={endSurfaceDrag} onPointerCancelCapture={endSurfaceDrag}
        onLostPointerCapture={endSurfaceDrag}>
        <SpectralSurface mode={mode} value={amount} action={action} travel={position - frame} />
      </div>
      <div className="etch-walkthrough-vignette pointer-events-none absolute inset-0" aria-hidden />
      <button type="button" onClick={() => exit(close)} className="etch-walkthrough-exit ui-focus absolute rounded">
        Leave <kbd>esc</kbd>
      </button>
      <section className="etch-walkthrough-caption" aria-describedby="etch-walkthrough-instruction">
        <div key={mode} className="etch-caption-exposure">
          <h1 id="etch-intro-title" className="type-display">{topic?.title ?? "Etch"}</h1>
          <p id="etch-walkthrough-instruction">
            {experiment?.experiment ?? topic?.prompt ?? "Scroll or drag left to begin."}
          </p>
        </div>
        {chapter === "create" && <div className="etch-walkthrough-tools" role="group" aria-label="Creative experiments">
          {STUDIO_TOOLS.map((item) => <button type="button" key={item.id} onPointerEnter={() => setTool(item.id)}
            onClick={() => setTool(item.id)} aria-pressed={tool === item.id} className="ui-focus">
            {LESSONS[item.id].title}
          </button>)}
        </div>}
      </section>
      {topic && <details key={chapter} className="etch-walkthrough-notes">
        <summary className="ui-focus">{FRAMES[frame].label} notes</summary>
        <ul className="space-y-2">
          {topic.topics.map((point) => <li key={point}>{point}</li>)}
        </ul>
        {chapter === "create" && <a className="ui-focus mt-3 block underline" href="/studio/attribution.txt" target="_blank" rel="noreferrer">Practice photo credit</a>}
      </details>}
      <div className="etch-film-edge">
        <div ref={transport} role="slider" aria-label="Film transport" aria-valuemin={0} aria-valuemax={last} aria-valuenow={frame}
          aria-valuetext={FRAMES[frame].label} aria-describedby="etch-film-gesture" tabIndex={0}
          onPointerDown={(event) => {
            if (closing || !event.isPrimary || event.button !== 0) return;
            event.currentTarget.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, frame };
            setDragging(true);
          }}
          onPointerMove={dragFilm} onPointerUp={releaseFilm} onPointerCancel={() => {
            drag.current = null;
            setDragging(false);
            setPull(0);
            setPosition(frame);
          }}
          className="etch-film-marks ui-focus" data-dragging={dragging || undefined}
          style={{ transform: `translateY(${pull * .40}px)` }}>
          {FRAMES.map((item, index) => <span key={item.label} aria-hidden data-current={index === frame || undefined} />)}
        </div>
        <p id="etch-film-gesture">{topic ? `Pull up or press ↵ to ${topic.open.toLowerCase()}` : "Drag the film edge · ← →"}</p>
      </div>
      <div className="etch-walkthrough-shutter pointer-events-none absolute inset-0" aria-hidden />
    </dialog>
  );
}

export function StudioGuide({ tool, setTool, close }: { tool: StudioTool; setTool: (tool: StudioTool) => void; close: () => void }) {
  const lesson = LESSONS[tool];
  const article = useRef<HTMLElement>(null);
  return <StudioDialog onClose={close} label="etch-guide-title">
    <div className="grid md:grid-cols-[200px_1fr]">
      <nav aria-label="Creative Studio tutorials" className="grid content-start gap-1 border-b border-white/10 bg-white/[.035] p-5 md:border-b-0 md:border-r md:p-6">
        {STUDIO_TOOLS.map((item) => <button type="button" key={item.id} aria-current={tool === item.id ? "page" : undefined}
          onClick={() => { setTool(item.id); article.current?.scrollTo(0, 0); }}
          className={`ui-focus rounded-md px-3 py-2 text-left text-sm ${tool === item.id ? "bg-white/12 text-white" : "text-white/65 hover:bg-white/5"}`}>
          {LESSONS[item.id].title}
        </button>)}
      </nav>
      <article ref={article} className="ui-scroll max-h-[78dvh] min-h-[400px] overflow-y-auto px-6 pb-10 pt-11 md:px-12">
        <h1 id="etch-guide-title" className="text-3xl font-semibold tracking-tight">{lesson.title}</h1>
        <p className="mt-2 text-sm text-white/65">{lesson.project}</p>
        {lesson.sections.map((section) => <section key={section.title} className="mt-7">
          <h2 className="text-base font-semibold">{section.title}</h2>
          <ol className="mt-2.5 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-white/75">
            {section.steps.map((step) => <li className="pl-1" key={step}>{step}</li>)}
          </ol>
        </section>)}
      </article>
    </div>
  </StudioDialog>;
}
