"use client";

import {
  useEffect, useMemo, useRef, useState, type PointerEvent as PenEvent,
} from "react";
import {
  IconArrowBackUp, IconArrowForwardUp, IconArrowLeft, IconArrowRight,
  IconArrowsMaximize, IconArrowsMinimize, IconBox, IconBrush, IconDownload,
  IconEraser, IconEye, IconHistory,
} from "@tabler/icons-react";
import { askConfirm } from "../../lib/platform";
import { playEditorSound } from "../../ui/feedback";
import { proofIssue } from "../components/proofRenderer";
import { hasCreativeEffects } from "../effects/settings";
import { useEditorState } from "../hooks/useEditorState";
import { toFileStem } from "../pageTypes";
import { useShell } from "../shell/useShell";
import { AfterHeading } from "./AfterHeading";
import { saveArtwork } from "./saveArtwork";
import { TimeRoll, type RollSource } from "./timeRoll";
import {
  activeStrokes, frameAt, frameWindow, makePaintCanvas, paintFrames, paintStroke,
  type PaintStep, type Point, type Stroke,
} from "./timePaint";
import "./timeBrush.css";

type Props = {
  active?: boolean;
  onClose: () => void;
  onBusy?: (busy: boolean) => void;
  onPress: (composite?: HTMLCanvasElement) => void;
};
type Gesture = {
  pen: number;
  stroke: Stroke;
  image?: ImageBitmap;
  before: HTMLCanvasElement;
  request?: number;
};

function message(error: unknown) {
  return error instanceof Error ? error.message : "This frame couldn’t be developed.";
}

function fitCanvas(target: HTMLCanvasElement, from: ImageBitmap) {
  target.width = from.width;
  target.height = from.height;
  target.getContext("2d")!.drawImage(from, 0, 0);
}

export function TimeBrush(props: Props) {
  const {
    imageSrc, imageInfo, rawSource, rawProgress, rawDevelop, settings, gradeGraph,
    textOverlay, watermark, history, historyIndex,
  } = useEditorState();
  const { cropDraft } = useShell();
  const roll = useMemo(() => imageInfo && ({
    imageSrc, imageInfo, rawSource, rawProgress, rawDevelop, settings, gradeGraph,
    textOverlay, watermark, current: historyIndex, frames: paintFrames(history, historyIndex, settings),
  }), [imageSrc, imageInfo, rawSource, rawProgress, rawDevelop, settings, gradeGraph, textOverlay,
    watermark, history, historyIndex]);
  const issue = cropDraft ? "Finish or cancel your crop before painting."
    : roll ? proofIssue(roll, "looks") : "Open a photo to use Time Brush.";
  if (!roll || issue) return <p className="tb-alert" role="alert">{issue}</p>;
  return <BrushSession key={history[historyIndex].id} {...props} source={roll} />;
}

function BrushSession({ source, active = true, onClose, onPress, onBusy }: Props & { source: RollSource }) {
  const { imageName, importSecondExposure, handleJumpToHistory } = useEditorState();
  const { frames, current, settings } = source;
  const [roll, setRoll] = useState<TimeRoll>();
  const [selected, setSelected] = useState(current ? current - 1 : 1);
  const [tool, setTool] = useState<"brush" | "erase">("brush");
  const [diameter, setDiameter] = useState(16);
  const [dark, setDark] = useState(false);
  const [awake, setAwake] = useState(true);
  const [peek, setPeek] = useState<"frame" | "before" | null>(null);
  const [reading, setReading] = useState<number[]>();
  const [sample, setSample] = useState<{ index: number; frame: ImageBitmap }>();
  const [proof, setProof] = useState<number>();
  const [steps, setSteps] = useState<PaintStep[]>([]);
  const [at, setAt] = useState(0);
  // Object identity distinguishes a new stroke on a branch after undo.
  const [savedThrough, setSavedThrough] = useState<PaintStep>();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [frameError, setFrameError] = useState<{ index: number; text: string }>();
  const base = useRef<HTMLCanvasElement>(null);
  const layer = useRef<HTMLCanvasElement>(null);
  const lettering = useRef<HTMLCanvasElement>(null);
  const original = useRef<HTMLCanvasElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const thumbs = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const timeout = useRef<number | undefined>(undefined);
  const present = useMemo(() => activeStrokes(steps, at), [steps, at]);
  const hasPaint = present.some(stroke => stroke.source >= 0);
  const dirty = hasPaint && savedThrough !== steps[at - 1];
  const visible = useMemo(() => reading || frameWindow(frames.length, selected), [frames.length, selected, reading]);
  const showFrame = peek === "frame" && proof === selected;
  const ready = !!roll && !roll.closed && !busy;
  const canPaint = ready && !peek && (tool === "erase" || (sample?.index === selected && sample.frame.width > 0));
  const canApply = !settings.secondExposure && !hasCreativeEffects(settings.creativeEffects);
  const frame = frames[selected];
  const practice = frames.some(f => f.index === null);

  useEffect(() => {
    const develop = new TimeRoll(source);
    const start = setTimeout(() => {
      void (async () => {
        const photo = await develop.sample(current, false, new AbortController().signal);
        if (develop.closed) return;
        fitCanvas(base.current!, photo);
        for (const canvas of [layer.current!, lettering.current!]) {
          canvas.width = photo.width;
          canvas.height = photo.height;
        }
        await develop.lettering(lettering.current!.getContext("2d")!);
        if (!develop.closed) setRoll(develop);
      })().catch(e => { if (!develop.closed) setError(message(e)); });
    }, 0);
    return () => {
      clearTimeout(start);
      clearTimeout(timeout.current);
      const pen = gesture.current;
      if (pen?.request) cancelAnimationFrame(pen.request);
      develop.dispose();
    };
  }, [source, current]);

  useEffect(() => {
    if (!roll || !active || roll.closed) return;
    const cancel = new AbortController();
    const { signal } = cancel;
    async function render(develop: TimeRoll) {
      const indices = [selected, ...visible.filter(index => index !== selected)];
      // Prioritise the actual historical frame under the finger when scrubbing.
      // During painting the registered, lettering-free paint source comes first.
      for (const index of indices) {
        if (signal.aborted || develop.closed) return;
        const selectedFrame = index === selected;
        const paint = async () => {
          const bitmap = await develop.sample(index, false, signal);
          if (!signal.aborted) setSample({ index, frame: bitmap });
        };
        try {
          if (selectedFrame && peek !== "frame") await paint();
          const image = await develop.sample(index, true, signal);
          if (signal.aborted) return;
          const canvas = thumbs.current?.querySelector<HTMLCanvasElement>(`canvas[data-index="${index}"]`);
          if (canvas) fitCanvas(canvas, image);
          if (selectedFrame) {
            fitCanvas(original.current!, image);
            setProof(index);
            setFrameError(undefined);
            if (peek === "frame") await paint();
          }
        } catch (e) {
          if (!signal.aborted && selectedFrame) setFrameError({ index, text: message(e) });
        }
      }
    }
    void render(roll);
    return () => cancel.abort();
  }, [active, peek, selected, visible, roll]);

  function pick(index: number) {
    if (gesture.current || busy) return;
    const next = (index + frames.length) % frames.length;
    setSelected(next);
    setTool(next === current ? "erase" : "brush");
  }

  function add(step: PaintStep) {
    setSteps([...steps.slice(0, at), step]);
    setAt(at + 1);
    setError("");
  }

  function plot(pen: Gesture) {
    pen.request = undefined;
    const canvas = layer.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(pen.before, 0, 0);
    paintStroke(ctx, pen.stroke, pen.image);
  }

  function trace(e: PenEvent<HTMLCanvasElement>) {
    if (!canPaint) return;
    const b = e.currentTarget.getBoundingClientRect();
    const position: Point = [(e.clientX - b.x) / b.width, (e.clientY - b.y) / b.height];
    if (ring.current) {
      ring.current.hidden = e.pointerType === "touch";
      ring.current.style.left = position[0] * 100 + "%";
      ring.current.style.top = position[1] * 100 + "%";
      ring.current.style.width = Math.min(b.width, b.height) * diameter / 100 + "px";
    }
    const pen = gesture.current;
    if (!pen || e.pointerId !== pen.pen) return;
    const last = pen.stroke.points.at(-1);
    if (last && Math.hypot((last[0] - position[0]) * b.width, (last[1] - position[1]) * b.height) < .6) return;
    pen.stroke.points.push(position);
    pen.request ??= requestAnimationFrame(() => plot(pen));
  }

  function start(e: PenEvent<HTMLCanvasElement>) {
    if (!canPaint || gesture.current || e.button !== 0) return;
    // Waking the floating controls on a touchscreen must not leave a dab.
    if (dark && !awake && e.pointerType === "touch") return;
    const before = makePaintCanvas(e.currentTarget);
    before.drawImage(e.currentTarget, 0, 0);
    e.currentTarget.setPointerCapture(e.pointerId);
    const erase = tool === "erase" || selected === current;
    gesture.current = {
      pen: e.pointerId, before: before.canvas, image: erase ? undefined : sample?.frame,
      stroke: { source: erase ? -1 : selected, diameter, points: [] },
    };
    trace(e);
  }

  function finish(e: PenEvent<HTMLCanvasElement>) {
    const pen = gesture.current;
    if (!pen || pen.pen !== e.pointerId) return;
    gesture.current = null;
    if (ring.current) ring.current.hidden = true;
    if (pen.request) cancelAnimationFrame(pen.request);
    if (e.type === "pointercancel") {
      const ctx = e.currentTarget.getContext("2d")!;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.drawImage(pen.before, 0, 0);
    } else {
      plot(pen);
      add(pen.stroke);
    }
    pen.before.width = 1;
  }

  async function go(delta: number) {
    const next = at + delta;
    if (!roll || busy || gesture.current || next < 0 || next > steps.length) return;
    setBusy("Repainting…");
    try {
      const image = await roll.compose(activeStrokes(steps, next), roll.preview, true);
      if (roll.closed) return;
      const ctx = layer.current!.getContext("2d")!;
      ctx.clearRect(0, 0, image.width, image.height);
      ctx.drawImage(image, 0, 0);
      image.width = 1;
      setAt(next);
      setError("");
    } catch (e) { setError(message(e)); }
    finally { setBusy(""); }
  }

  function wake() {
    setAwake(true);
    clearTimeout(timeout.current);
    timeout.current = window.setTimeout(() => setAwake(false), 2600);
  }

  function toggle() {
    if (gesture.current) return;
    setDark(!dark);
    if (!dark) wake();
    release();
  }

  function changeTool(next: "brush" | "erase") {
    if (gesture.current) return;
    if (next === "brush" && selected === current) pick(current ? current - 1 : 1);
    else setTool(next);
  }

  function resize(n: number) {
    setDiameter(Math.min(60, Math.max(1, n)));
  }

  function release() {
    setPeek(null);
    setReading(undefined);
  }

  useEffect(() => {
    if (!active) return;
    const key = (e: KeyboardEvent) => {
      const modal = e.target instanceof HTMLElement && e.target.closest("dialog");
      if (busy || (modal && modal !== layer.current?.closest("dialog"))) return;
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") void go(e.shiftKey ? 1 : -1);
      else if (e.metaKey || e.ctrlKey || e.altKey) return;
      else if ((dark && k === "escape") || k === "f") toggle();
      else if (k === "[" || k === "]") resize(diameter + (k === "]" ? 2 : -2));
      else if (k === "e" || k === "b") changeTool(k === "e" ? "erase" : "brush");
      else if (/^[1-6]$/.test(k) && +k <= visible.length) pick(visible[+k - 1]);
      else return;
      if (dark) wake();
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", key, true);
    window.addEventListener("blur", release);
    return () => {
      window.removeEventListener("keydown", key, true);
      window.removeEventListener("blur", release);
    };
  });

  async function deliver(layerOnly: boolean) {
    if (!roll || busy || gesture.current) return;
    setError("");
    onBusy?.(true);
    setBusy(layerOnly ? "Preparing paint layer…" : "Developing print…");
    let canvas: HTMLCanvasElement | undefined;
    try {
      canvas = await roll.compose(present, roll.print, layerOnly);
      if (roll.closed) return;
      if (layerOnly) {
        const blob = await new Promise<Blob>((resolve, reject) => canvas!.toBlob(b => {
          if (b) resolve(b);
          else reject(new Error("The layer could not be encoded."));
        }, "image/png"));
        if (roll.closed) return;
        await importSecondExposure(new File([blob], "Time Brush.png", { type: "image/png" }), true);
        if (!roll.closed) { playEditorSound("develop"); onClose(); }
      } else {
        if (await saveArtwork(canvas, toFileStem(imageName) + "-Time-Brush")) setSavedThrough(steps[at - 1]);
      }
    } catch (e) { setError(message(e)); }
    finally {
      if (canvas) canvas.width = 1;
      onBusy?.(false);
      setBusy("");
    }
  }

  function transfer() {
    if (!roll || !ready || gesture.current) return;
    const out = makePaintCanvas(roll.preview);
    for (const canvas of [base, layer, lettering]) out.drawImage(canvas.current!, 0, 0);
    onPress(out.canvas);
  }

  function scrub(e: PenEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const b = e.currentTarget.getBoundingClientRect();
    pick(frameAt(visible, (e.clientX - b.left) / b.width));
  }

  async function jump() {
    if (frame.index === null || current === selected || busy) return;
    if (dirty && !await askConfirm("Discard your brush strokes and return to this step?", {
      title: "Time Machine", confirmLabel: "Return to step",
    })) return;
    handleJumpToHistory(frame.index);
    onClose();
  }

  const size = (compact = false) => <label className="tb-size">
    {!compact && <span>Brush size <output>{diameter}%</output></span>}
    <input type="range" min="1" max="60" value={diameter}
      aria-label={compact ? "Darkroom brush size" : "Brush size"} aria-valuetext={diameter + "%"}
      onChange={event => resize(+event.target.value)} />
  </label>;
  const arrows = (step: number) => <button type="button" disabled={!ready}
    aria-label={step < 0 ? "Previous frame" : "Next frame"} onClick={() => pick(selected + step)}>
    {step < 0 ? <IconArrowLeft /> : <IconArrowRight />}
  </button>;
  const eraser = <button type="button" aria-pressed={tool === "erase"} aria-label="Erase"
    onClick={() => changeTool(dark && tool === "erase" ? "brush" : "erase")}>
    <IconEraser />{!dark && "Erase"}
  </button>;
  const alert = error || (frameError?.index === selected ? frameError.text : "");
  const status = alert || busy || (!roll ? "Developing photograph…" :
    peek === "frame" ? (showFrame ? frame.label : "Developing " + frame.label + "…") :
    peek === "before" ? "Before paint" :
    !canPaint && active ? "Loading paint…" : "");

  return <section className={"ah-time" + (dark ? " ah-dark" : "")} aria-label="Time Brush"
    data-dirty={dirty} data-awake={awake} onPointerMove={dark ? wake : undefined} onPointerDown={dark ? wake : undefined}
    onFocus={dark ? wake : undefined}>
    <div className="tb-stage">
      <div className="tb-floating">
        <button type="button" disabled={!ready || !at} title="Undo brush stroke" aria-label="Undo brush stroke"
          onClick={() => void go(-1)}><IconArrowBackUp /></button>
        <button type="button" disabled={!ready || at === steps.length} title="Redo brush stroke" aria-label="Redo brush stroke"
          onClick={() => void go(1)}><IconArrowForwardUp /></button>
        <button type="button" title="Darkroom · F" onClick={toggle} aria-label={dark ? "Exit Darkroom" : "Enter Darkroom"}>
          {dark ? <><IconArrowsMinimize />Exit</> : <><IconArrowsMaximize />Darkroom</>}
        </button>
      </div>
      <div className="tb-image" style={{ aspectRatio: roll ? roll.preview.width / roll.preview.height : 1,
        width: roll ? `min(100cqw, ${100 * roll.preview.width / roll.preview.height}cqh)` : undefined }}>
        <canvas ref={base} aria-hidden="true" />
        <canvas ref={layer} aria-label="Paint with a previous edit" className="tb-paint" data-ready={canPaint}
          onPointerDown={start} onPointerMove={trace}
          onPointerLeave={() => { if (ring.current) ring.current.hidden = true; }}
          onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish} hidden={peek === "before"} />
        <canvas ref={lettering} aria-hidden="true" />
        <span ref={ring} hidden className="tb-ring" data-erase={tool === "erase"} />
      </div>
      <canvas ref={original} hidden={!showFrame} className="tb-proof" aria-label="Earlier photograph" />
      {status && <p role={alert ? "alert" : "status"} className="tb-status">{status}</p>}
      {dark && <div className="tb-strip">
        {arrows(-1)}
        <button type="button" title={frame.label} onClick={() => pick(selected + 1)}>{frame.label}</button>
        {arrows(1)}{size(true)}{eraser}
      </div>}
    </div>

    <div className="tb-panel" hidden={dark}>
      <header>
        <AfterHeading name="Time Brush" />
        <p>{practice ? "Your next edits will appear here. Try a practice look and paint it onto your photo."
          : "Pick an earlier edit and paint it back into this one. Your lettering stays on top."}</p>
      </header>

      <div className="tb-machine">
        <div className="tb-line"><strong>Time Machine</strong>
          <small>{practice ? "Practice looks" : frames.length > 6 ? `${selected + 1} of ${frames.length}` : "Drag to scrub"}</small></div>
        <div ref={thumbs} className="tb-frames" role="group" aria-label="Paint source"
          onPointerDown={e => {
            if (e.button !== 0 || busy || gesture.current) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            setReading(visible);
            setPeek("frame");
            scrub(e);
          }} onPointerMove={scrub} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          {visible.map(index => <button key={index} type="button" title={frames[index].label}
            aria-label={"Paint from " + frames[index].label} aria-pressed={selected === index}
            onClick={e => { if (!e.detail) pick(index); }}
            onKeyDown={e => {
              if (e.key === " " || e.key === "Enter") { e.preventDefault(); pick(index); setPeek("frame"); }
            }} onKeyUp={release} onBlur={e => {
              if (!thumbs.current?.contains(e.relatedTarget)) release();
            }}>
            <canvas data-index={index} aria-hidden="true" />
            <span>{index === current ? "Now" : String(index + 1).padStart(2, "0")}</span>
          </button>)}
        </div>
        {frames.length > 6 && <input type="range" aria-label="Scrub editing history" min={0} max={frames.length - 1}
          value={selected} onChange={e => pick(+e.target.value)} onPointerDown={() => setPeek("frame")}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
          onKeyDown={() => setPeek("frame")} onKeyUp={release} onBlur={release} />}
        <div className="tb-caption">{arrows(-1)}
          <span title={frame.label}>{selected === current ? "Current edit" : frame.label}</span>{arrows(1)}
          {!practice && <button type="button" title="Return to step" aria-label="Return to step"
            disabled={!ready || frame.index === null || current === selected} onClick={() => void jump()}>
            <IconHistory />Restore
          </button>}
        </div>
      </div>

      <div className="tb-modes">
        <button type="button" aria-pressed={tool === "brush"} onClick={() => changeTool("brush")}><IconBrush />Brush</button>
        {eraser}
      </div>
      {size()}
      <div className="tb-output">
        <div className="tb-line">
          <button type="button" onPointerDown={e => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setPeek("before");
          }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
            onKeyDown={e => { if (e.key === " " || e.key === "Enter") setPeek("before"); }}
            onKeyUp={release} onBlur={release}>
            <IconEye />Hold to compare
          </button>
          <button type="button" disabled={!ready || !present.length} onClick={() => {
            const canvas = layer.current!;
            canvas.getContext("2d")!.clearRect(0, 0, canvas.width, canvas.height);
            add("clear");
          }}>Clear paint</button>
        </div>
        <p>{canApply ? "Apply adds a layer in Double Exposure. Undo to remove it."
          : "Your exposure or effects stay intact. Save a print or use it as artwork."}</p>
        <div className="tb-actions">
          <button type="button" disabled={!ready} onClick={() => void deliver(false)}
            title={roll && `${roll.print.width} × ${roll.print.height} · PNG`}><IconDownload />Save PNG</button>
          <button type="button" disabled={!ready} onClick={transfer}><IconBox />Recipe Press</button>
        </div>
        {canApply && <button type="button" className="tb-apply" disabled={!ready || !hasPaint}
          onClick={() => void deliver(true)}>Apply Time Brush</button>}
      </div>
    </div>
  </section>;
}
