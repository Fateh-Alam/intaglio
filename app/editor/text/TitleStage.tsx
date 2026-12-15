"use client";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { IconArrowsDiagonal2, IconRotateClockwise, IconCheck } from "@tabler/icons-react";
import type { TextOverlaySettings } from "../../components/CinematicTextOverlay";
import RenderedOverlayCanvas from "../../components/RenderedOverlayCanvas";
import type { WatermarkSettings } from "../../types/editor";
import { flag } from "../../ui/localPreferences";
import { FeedbackContext } from "../../ui/Interface";
import { ensureOverlayFonts } from "../render/overlayCompositor";
import { layoutTitles, type LayerLayout } from "./titleEngine";
import { resolveTitles, type TitleLayer } from "./titleModel";
import { atTime, SUBTITLE_PREVIEW } from "./subtitles";
import { isBadge } from "./stickers";

const blank: WatermarkSettings = { enabled: false, text: "", position: "bottom-right", opacity: 0, size: 0 };
export const STAMP_EVENT = "silvergrain:stamp";
export const TITLE_EDIT_EVENT = "etch:edit-title";
export interface TitleEditing {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  showSafeGuides: boolean;
}

export function layerName(layer: TitleLayer) {
  if (layer.label) return layer.label;
  return isBadge(layer)
    ? "Sticker"
    : { title: "Title", caption: "Caption", dateline: "Dateline", credits: "Credits", text: "Text" }[layer.kind];
}

type Mode = "move" | "rotate" | "scale";
type Gesture = {
  start: TitleLayer;
  pointer: number;
  mode: Mode;
  x: number;
  y: number;
  cx: number;
  cy: number;
  radius: number;
  angle: number;
  snap?: string;
};
type Drag = { x?: number; y?: number; value: string };
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const degrees = (v: number) => ((v + 540) % 360) - 180;

export function TitleStage({
  text,
  setText,
  watermark = blank,
  width,
  height,
  zoom,
  editing,
}: {
  text: TextOverlaySettings;
  setText?: React.Dispatch<React.SetStateAction<TextOverlaySettings>>;
  watermark?: WatermarkSettings;
  width: number;
  height: number;
  zoom?: number;
  editing?: TitleEditing | null;
}) {
  const feedback = useContext(FeedbackContext);
  const surface = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [input, setInput] = useState<{ id: string; value: string } | null>(null);
  const [stamp, setStamp] = useState<string | null>(null);
  useEffect(() => {
    if (!feedback) return;
    let timer: number;
    const apply = (e: Event) => {
      if (flag("reduceMotion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      setStamp((e as CustomEvent<string>).detail);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setStamp(null), 460);
    };
    window.addEventListener(STAMP_EVENT, apply);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(STAMP_EVENT, apply);
    };
  }, [feedback]);
  const [timing, setTiming] = useState<number | null>(null);
  useEffect(() => {
    const seek = (e: Event) => setTiming((e as CustomEvent<number | null>).detail);
    window.addEventListener(SUBTITLE_PREVIEW, seek);
    return () => window.removeEventListener(SUBTITLE_PREVIEW, seek);
  }, []);
  const active = input && editing?.selectedId === input.id ? input : null;
  const original = useMemo(() => resolveTitles(text), [text]);
  const preview = useMemo(
    () => (timing === null ? text : { ...text, titles: atTime(original, timing) }),
    [timing, original, text],
  );
  const [layouts, setLayouts] = useState<LayerLayout[]>([]);
  const visible = !!editing && timing === null;
  useEffect(() => {
    if (!visible || !width || !height) return;
    let cancelled = false;
    const canvas = document.createElement("canvas");
    const g = canvas.getContext("2d");
    void ensureOverlayFonts({ text: preview, watermark }).then(() => {
      if (!cancelled && g)
        setLayouts(
          layoutTitles(resolveTitles(preview), width, height, (v, font) => {
            g.font = font;
            return g.measureText(v).width;
          }),
        );
    });
    return () => {
      cancelled = true;
    };
  }, [preview, watermark, width, height, visible]);

  function patch(id: string, change: Partial<TitleLayer>) {
    setText?.((current) => {
      const doc = resolveTitles(current);
      return {
        ...current,
        titles: { ...doc, layers: doc.layers.map((l) => (l.id === id && !l.locked ? { ...l, ...change } : l)) },
      };
    });
  }

  function begin(e: React.PointerEvent, layer: TitleLayer, mode: Mode) {
    if (e.button !== 0 || gesture.current || layer.locked) return;
    e.stopPropagation();
    const rect = surface.current!.getBoundingClientRect();
    const cx = rect.left + layer.x * rect.width,
      cy = rect.top + layer.y * rect.height;
    editing?.onSelect(layer.id);
    window.dispatchEvent(new CustomEvent(TITLE_EDIT_EVENT, { detail: layer.id }));
    feedback?.prepare();
    gesture.current = {
      start: layer,
      pointer: e.pointerId,
      mode,
      x: e.clientX,
      y: e.clientY,
      cx,
      cy,
      radius: Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy)),
      angle: Math.atan2(e.clientY - cy, e.clientX - cx),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    const state = gesture.current;
    if (!state || e.pointerId !== state.pointer) return;
    const { start, cx, cy, mode } = state;
    const dx = e.clientX - state.x,
      dy = e.clientY - state.y;
    if (!drag && Math.hypot(dx, dy) < 2) return;
    const tick = (snap: string) => {
      if (snap && snap !== state.snap) feedback?.play("tick");
      state.snap = snap;
    };
    if (mode === "scale") {
      const size = clamp(
        (start.size * Math.hypot(e.clientX - cx, e.clientY - cy)) / state.radius,
        0.008,
        isBadge(start) ? 1 : 0.6,
      );
      patch(start.id, { size });
      setDrag({ value: (size * 100).toFixed(1) + "%" });
    } else if (mode === "rotate") {
      const a = degrees(
        (start.rotation ?? 0) + ((Math.atan2(e.clientY - cy, e.clientX - cx) - state.angle) * 180) / Math.PI,
      );
      const stop = Math.round(a / 15) * 15;
      const snap = e.shiftKey || (!e.altKey && Math.abs(stop - a) < 2);
      const rotation = snap ? stop : Math.round(a * 10) / 10;
      patch(start.id, { rotation });
      tick(snap ? String(stop) : "");
      setDrag({ value: rotation + "°" });
    } else {
      const x = clamp(start.x + dx / width),
        y = clamp(start.y + dy / height);
      const near = (v: number, length: number) =>
        e.altKey ? undefined : [0.5, 1 / 3, 2 / 3, 0.05, 0.95].find((n) => Math.abs(v - n) * length < 5);
      const sx = near(x, width),
        sy = near(y, height);
      tick(sx !== undefined || sy !== undefined ? [sx, sy].join("/") : "");
      patch(start.id, { x: sx ?? x, y: sy ?? y });
      setDrag({ x: sx, y: sy, value: Math.round((sx ?? x) * 100) + " · " + Math.round((sy ?? y) * 100) + "%" });
    }
  }
  function end(e: React.PointerEvent) {
    if (e.pointerId !== gesture.current?.pointer) return;
    gesture.current = null;
    setDrag(null);
  }
  const typing = original.layers.find((l) => l.id === active?.id);
  const editingId = useRef<string | null>(null);
  function startTyping(layer: TitleLayer) {
    if (layer.locked) return;
    editing?.onSelect(layer.id);
    editingId.current = layer.id;
    setInput({ id: layer.id, value: layer.text });
  }
  function finish(commit: boolean) {
    if (!commit && typing && active && editingId.current === active.id && active.value !== typing.text)
      patch(active.id, { text: active.value });
    editingId.current = null;
    setInput(null);
  }

  return (
    <>
      <RenderedOverlayCanvas text={preview} watermark={watermark} aspect={width / height} zoom={zoom} />
      {editing && visible && (
        <div
          ref={surface}
          className="type-stage"
          data-dragging={drag ? true : undefined}
          data-export-ignore="true"
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onLostPointerCapture={end}
          onPointerDown={(e) => {
            e.stopPropagation();
            if (e.target === e.currentTarget) editing.onSelect(null);
          }}
        >
          {(editing.showSafeGuides || drag) && (
            <>
              <i style={{ inset: "3.5%", borderStyle: "dashed" }} />
              <i style={{ inset: "5%" }} />
            </>
          )}
          {drag?.x !== undefined && (
            <i className="type-snap" style={{ left: drag.x * 100 + "%", height: "100%" }} />
          )}
          {drag?.y !== undefined && <i className="type-snap" style={{ top: drag.y * 100 + "%", width: "100%" }} />}
          {layouts.map((layout) => {
            const l = original.layers.find((item) => item.id === layout.id);
            if (!l || !l.enabled || l.locked) return null;
            const { box } = layout;
            const on = l.id === editing.selectedId && !active;
            return (
              <div
                key={l.id}
                className="type-target"
                data-selected={on || undefined}
                style={{
                  left: box.x - 6,
                  top: box.y - 6,
                  width: box.width + 12,
                  height: box.height + 12,
                  transform: "rotate(" + (l.rotation ?? 0) + "deg)",
                }}
              >
                <div
                  className="type-move"
                  role="button"
                  tabIndex={0}
                  aria-label={layerName(l) + ": " + l.text.split("\n")[0]}
                  aria-pressed={on}
                  data-testid={"title-handle-" + l.id}
                  onFocus={() => editing.onSelect(l.id)}
                  onPointerDown={(e) => {
                    if (e.button === 0) e.currentTarget.focus({ preventScroll: true });
                    begin(e, l, "move");
                  }}
                  onDoubleClick={() => startTyping(l)}
                  onKeyDown={(e) => {
                    const delta: Record<string, number[]> = {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    };
                    const d = delta[e.key],
                      step = e.shiftKey ? 0.02 : 0.004;
                    if (d) patch(l.id, { x: clamp(l.x + step * d[0]), y: clamp(l.y + step * d[1]) });
                    else if (e.key === "Enter" || e.key === " ") startTyping(l);
                    else if (e.key === "Escape") editing.onSelect(null);
                    else return;
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                />
                {on && l.id === stamp && feedback && (
                  <div aria-hidden className="type-burst">
                    {Array.from({ length: 12 }, (_, i) => (
                      <span key={i} style={{ transform: "rotate(" + i * 30 + "deg)" }}>
                        <b style={{ animationDelay: (i % 3) * 20 + "ms" }} />
                      </span>
                    ))}
                  </div>
                )}
                {on && (
                  <>
                    <button
                      className="type-handle rotate"
                      aria-label="Rotate layer"
                      onPointerDown={(e) => begin(e, l, "rotate")}
                      onKeyDown={(e) => {
                        if (e.key.startsWith("Arrow")) {
                          e.preventDefault();
                          patch(l.id, {
                            rotation: degrees(
                              (l.rotation ?? 0) +
                                (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1) * (e.shiftKey ? 15 : 1),
                            ),
                          });
                        }
                      }}
                      onDoubleClick={() => patch(l.id, { rotation: 0 })}
                    >
                      <IconRotateClockwise size={15} />
                    </button>
                    <button
                      className="type-handle scale"
                      aria-label="Resize layer"
                      onPointerDown={(e) => begin(e, l, "scale")}
                      onKeyDown={(e) => {
                        if (e.key.startsWith("Arrow")) {
                          e.preventDefault();
                          patch(l.id, {
                            size: clamp(
                              l.size + (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1) * 0.005,
                              0.008,
                              isBadge(l) ? 1 : 0.6,
                            ),
                          });
                        }
                      }}
                    >
                      <IconArrowsDiagonal2 size={15} />
                    </button>
                  </>
                )}
              </div>
            );
          })}
          {drag && <output className="type-readout">{drag.value}</output>}
          {active && typing && (
            <div
              className="type-inline"
              style={{
                left: clamp(typing.x * width, Math.min(width / 2, 138), Math.max(width / 2, width - 138)),
                top: typing.y > 0.5 ? "5%" : undefined,
                bottom: typing.y <= 0.5 ? "5%" : undefined,
              }}
            >
              <textarea
                rows={2}
                aria-label="Edit on photograph"
                autoFocus
                onFocus={(e) => e.target.select()}
                value={typing.text}
                onChange={(e) => patch(typing.id, { text: e.target.value })}
                onBlur={() => finish(true)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
                    e.preventDefault();
                    e.stopPropagation();
                    finish(e.key === "Enter");
                  }
                }}
              />
              <button
                aria-label="Done typing"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => finish(true)}
              >
                <IconCheck size={18} />
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
