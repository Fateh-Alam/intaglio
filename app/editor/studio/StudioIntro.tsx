"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { isDesktopApp } from "../../lib/platform";
import { SpectralSurface } from "./SpectralSurface";
import { STUDIO_TOOLS, type StudioTool } from "./StudioPanel";
import { LESSONS } from "./lessons";
import { CHAPTERS, WALKTHROUGH, type Chapter, type SpectralMode } from "./onboarding";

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
const FRAME_WIDTH = 132;
const last = FRAMES.length - 1;
const clampFrame = (frame: number) => Math.max(0, Math.min(last, frame));

export function StudioIntro({ close, start }: { close: () => void; start: (chapter: Chapter, tool: StudioTool) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const transport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; frame: number; axis?: "x" | "y" } | null>(null);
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
      element?.close();
      void fullscreen.then((window) => window?.setFullscreen(false)).catch(() => undefined);
    };
  }, []);

  const openFrame = () => {
    if (chapter) start(chapter, tool);
    else setPosition(1);
  };

  const key = (event: KeyboardEvent<HTMLDivElement>) => {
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
      const center = event.currentTarget.getBoundingClientRect().left + event.currentTarget.clientWidth / 2;
      const offset = Math.round((event.clientX - center) / FRAME_WIDTH);
      if (offset) return setPosition(clampFrame(frame + offset));
      if (event.detail > 1) return openFrame();
    }
    setPosition(frame);
  };

  return (
    <dialog ref={dialog} aria-labelledby="etch-intro-title" onCancel={(event) => { event.preventDefault(); close(); }}
      className="ui-root fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-[#060504] p-0 text-[#eee2d0] backdrop:bg-[#060504]">
      <div className="absolute inset-0 cursor-crosshair bg-[radial-gradient(ellipse_at_48%_37%,#16120e,#090806_52%,#030302_92%)]"
        onWheel={(event) => setAmount((value) => Math.max(0, Math.min(1, value - event.deltaY * 0.0014)))}>
        <SpectralSurface mode={mode} value={amount} action={action} />
      </div>
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/95" />
      <div className="absolute inset-x-0 top-0 flex items-start justify-between px-6 pt-5 sm:px-10 sm:pt-8">
        <div className="pointer-events-none select-none text-[21px] font-medium tracking-[-.06em]">Etch</div>
        <button type="button" onClick={close} className="ui-focus rounded px-2 py-1 text-xs text-white/70 hover:text-white">
          <kbd className="mr-1.5 font-mono text-white/90">Esc</kbd> Leave walkthrough
        </button>
      </div>
      <section key={mode} className="etch-walkthrough-caption pointer-events-none absolute bottom-[145px] left-6 right-6 sm:bottom-[175px] sm:left-10 sm:right-10" aria-describedby="etch-walkthrough-instruction">
        <h1 id="etch-intro-title" className="type-display max-w-[16em] text-[clamp(3rem,7.35vw,7.7rem)] leading-[.86] drop-shadow-lg">
          {topic?.title ?? "Everything starts with light."}
        </h1>
        <p id="etch-walkthrough-instruction" className="mt-4 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
          {experiment?.experiment ?? topic?.prompt ?? "Brush across the water to send a ripple. Pull the strip left to begin."}
        </p>
        {topic && <ul className="mt-4 grid max-w-[66rem] gap-2 text-[12px] leading-relaxed text-white/80 md:grid-cols-3 md:gap-5">
          {topic.topics.map((point) => <li className="border-l border-white/35 pl-3" key={point}>{point}</li>)}
        </ul>}
        {chapter === "create" && <div className="pointer-events-auto mt-3 flex flex-wrap gap-3 text-xs text-white/80">
          {STUDIO_TOOLS.map((item, index) => <span key={item.id} onPointerEnter={() => setTool(item.id)}
            className={tool === item.id ? "text-white underline decoration-white/55 underline-offset-4" : "text-white/60"}>
            {index + 1} {LESSONS[item.id].title}
          </span>)}
          {tool === "motion" && <a className="ui-focus text-white/65 underline" href="/studio/attribution.txt" target="_blank" rel="noreferrer">Practice photo credit</a>}
        </div>}
      </section>
      <div className="absolute inset-x-0 bottom-0 border-t border-[#eee2d0]/15 bg-[#0d0b09]/95 pt-3 pb-3">
        <div className="pointer-events-none absolute top-2 bottom-9 left-1/2 z-10 w-px bg-[#e2ac8b] shadow-[0_0_13px_2px_#b46d4866]" />
        <div ref={transport} role="slider" aria-label="Film transport" aria-valuemin={0} aria-valuemax={last} aria-valuenow={frame}
          aria-valuetext={FRAMES[frame].label} tabIndex={0} onKeyDown={key}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, frame };
            setDragging(true);
          }}
          onPointerMove={dragFilm} onPointerUp={releaseFilm} onPointerCancel={() => {
            drag.current = null; setDragging(false); setPull(0); setPosition(frame);
          }}
          className="group relative h-[76px] w-full cursor-grab touch-none select-none overflow-visible focus-visible:outline-none active:cursor-grabbing">
          <div className={`pointer-events-none absolute left-1/2 flex h-full ${dragging ? "" : "motion-safe:transition-transform motion-safe:duration-[460ms] motion-safe:ease-[cubic-bezier(.16,1,.3,1)]"}`}
            style={{ transform: `translate3d(${-position * FRAME_WIDTH - FRAME_WIDTH / 2}px,${pull}px,0)` }}>
            {FRAMES.map((item, index) => <div key={item.label} style={{ width: FRAME_WIDTH }} aria-hidden className={`relative grid place-content-center overflow-hidden border-r border-black/70 text-center text-sm font-medium ${index === frame ? "bg-[#cd8a70] text-[#20140f] group-focus-visible:ring-1 group-focus-visible:ring-inset group-focus-visible:ring-[#f3d1ac]" : "bg-[#2a221c] text-[#dfcdb8]"}`}>
              <div className="absolute inset-x-1 top-1 h-1.5 bg-[repeating-linear-gradient(90deg,_#100c09_0_7px,_transparent_7px_15px)]" />
              <div className="absolute inset-x-1 bottom-1 h-1.5 bg-[repeating-linear-gradient(90deg,_#100c09_0_7px,_transparent_7px_15px)]" />
              {item.label}
            </div>)}
          </div>
        </div>
        <p role="status" className="pointer-events-none relative z-10 mx-4 mt-2 text-center text-xs text-white/75">
          {chapter ? `Drag to travel · Pull up or press Enter to ${topic?.open.toLowerCase()} · Space to interact` : "Drag the strip left · Arrow keys move the film · Space sends a ripple"}
        </p>
      </div>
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
