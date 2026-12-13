"use client";

import React, { useId, useRef, useState } from "react";
import { Tooltip } from "./Tooltip";
import { FeedbackContext } from "./Interface";
import { createDetent } from "./feedback";
import { defaultDisplay, formatSliderValue, parseSliderValue, sliderDrag, sliderNudge, type SliderDisplay } from "./sliderValues";

export interface DevSliderProps {
  label: string;
  /** Accessible slider name when the visible label is abbreviated (e.g. "Lum"). */
  ariaLabel?: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  /** Keyboard step in internal units (Shift ×10, Alt ÷10). */
  step?: number;
  onChange: (value: number) => void;
  /** Fired once when an interaction ends: pointer up, Enter, key up, reset. */
  onCommit?: (value: number) => void;
  /** Scale and units shared by the readout and editable field. */
  display?: SliderDisplay;
  /** CSS background for a semantic track (e.g. a temperature gradient). */
  track?: string;
  /** Mark whole photographic stops, keeping the values between them continuous. */
  exposureScale?: boolean;
  hint?: string;
  disabled?: boolean;
  /** Quiet explanation shown when this control depends on another control being active. */
  disabledHint?: string;
  /** Render disabledHint inline under the track (defaults to true; set false to avoid repeating on paired sliders). */
  showDisabledCaption?: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * The Develop slider. Click the track to jump, drag the thumb relatively,
 * hold Alt for fine control, double-click to reset, click the number to type.
 */
export function DevSlider({
  label,
  ariaLabel,
  value,
  min,
  max,
  defaultValue = 0,
  step,
  onChange,
  onCommit,
  display,
  track,
  exposureScale,
  hint,
  disabled,
  disabledHint,
  showDisabledCaption = true,
}: DevSliderProps) {
  const feedback = React.useContext(FeedbackContext);
  const id = useId();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    pointerId: number; lastX: number; startX: number; startValue: number; width: number; fine: boolean; thumb: boolean;
    crossed?: (value: number) => boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const initialText = useRef<string | null>(null);
  // Props lag behind emitted values during a drag; commit the latest emitted one.
  const latestRef = useRef(value);

  const safeValue = Number.isFinite(value) ? value : defaultValue;
  const range = max - min || 1;
  const keyStep = step ?? range / 200;
  const pct = ((clamp(safeValue, min, max) - min) / range) * 100;
  const defaultPct = ((clamp(defaultValue, min, max) - min) / range) * 100;
  const changed = Math.abs(safeValue - defaultValue) > 1e-9;
  const units = display ?? defaultDisplay(min, max);
  const text = formatSliderValue(safeValue, units);
  const beginEdit = (typed?: string) => {
    initialText.current = formatSliderValue(safeValue, { ...units, signed: false, digits: 6 });
    setEditing(typed ?? initialText.current);
  };

  const emit = (next: number) => {
    const clamped = clamp(next, min, max);
    const previous = dragRef.current ? latestRef.current : safeValue;
    latestRef.current = clamped;
    if (clamped !== previous) onChange(clamped);
    return clamped;
  };

  const onCommitValue = (value: number) => {
    const next = emit(value);
    if (next !== safeValue) onCommit?.(next);
  };

  const reset = () => {
    if (disabled || !changed) return;
    onCommitValue(defaultValue);
  };

  const valueAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return safeValue;
    return min + clamp((clientX - rect.left) / rect.width, 0, 1) * range;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || dragRef.current || event.button !== 0 || event.detail > 1) return;
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const onThumb = (event.target as HTMLElement).dataset.thumb === "true";
    const start = onThumb || event.altKey ? safeValue : emit(valueAt(event.clientX));
    const tactile = feedback !== null;
    if (tactile) feedback.prepare();
    latestRef.current = start;
    dragRef.current = {
      pointerId: event.pointerId, lastX: event.clientX, startX: event.clientX, startValue: start, width: rect.width,
      fine: event.altKey, thumb: onThumb,
      crossed: tactile && min < defaultValue && defaultValue < max
        ? createDetent(start, defaultValue, 3 * range / rect.width) : undefined,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || disabled) return;
    // Switching precision in the middle of a drag must not teleport the cap.
    if (drag.fine !== event.altKey) {
      drag.startValue = latestRef.current;
      drag.startX = drag.lastX;
      drag.fine = event.altKey;
    }
    drag.lastX = event.clientX;
    const next = emit(sliderDrag(event.clientX - drag.startX, drag.width, drag.startValue, defaultValue, range, drag.thumb, drag.fine));
    if (drag.crossed?.(next)) feedback?.play("tick");
  };

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    onCommit?.(latestRef.current);
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.metaKey || event.ctrlKey || dragRef.current) return;
    const next = sliderNudge(safeValue, keyStep, event);
    if (next !== null || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      emit(next ?? (event.key === "Home" ? min : max));
    } else if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      reset();
    } else if (event.key === "Enter" || /^[0-9.,+-]$/.test(event.key)) {
      event.preventDefault();
      event.stopPropagation();
      beginEdit(event.key === "Enter" ? undefined : event.key);
    }
  };

  const onKeyUp = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || event.metaKey || event.ctrlKey || dragRef.current) return;
    if (["ArrowRight", "ArrowUp", "ArrowLeft", "ArrowDown", "Home", "End", "PageUp", "PageDown"].includes(event.key)) {
      onCommit?.(latestRef.current);
    }
  };

  const commitText = (cancel = false) => {
    const initial = initialText.current;
    if (editing === null || initial === null) return;
    initialText.current = null;
    setEditing(null);
    // A drag can have much more precision than its readout. Looking at the
    // field and leaving it alone must not round the photo or add an undo step.
    if (cancel || disabled || editing.trim() === initial) return;
    const parsed = parseSliderValue(editing, units);
    if (parsed !== null) onCommitValue(parsed);
  };

  const fillLeft = Math.min(pct, defaultPct);
  const fillWidth = Math.abs(pct - defaultPct);
  const showTick = defaultPct > 0.5 && defaultPct < 99.5;

  const effectiveHint = disabled && disabledHint ? disabledHint : hint;
  const labelNode = (
    <label
      htmlFor={id}
      onDoubleClick={reset}
      className={`truncate text-[12px] transition-colors ${disabled ? "cursor-not-allowed text-[var(--ui-text-3)]" : `cursor-default ${changed ? "text-[var(--ui-text)]" : "text-[var(--ui-text-2)]"} group-hover/slider:text-[var(--ui-text)]`}`}
    >
      {label}
    </label>
  );

  return (
    <div className="sg-slider group/slider relative py-[3px]" data-exposure={exposureScale || undefined}
      data-held={dragging || undefined} data-modified={changed || undefined}>
      <div className={disabled ? "opacity-45" : ""}>
        <div className="sg-legend flex h-[18px] items-center justify-between gap-3">
          {effectiveHint ? <Tooltip content={effectiveHint} side="left">{labelNode}</Tooltip> : labelNode}
          {editing !== null && !disabled ? (
            <input
              aria-label={`${ariaLabel ?? label} value`}
              autoFocus
              inputMode="decimal"
              value={editing}
              onFocus={(event) => { if (editing === initialText.current) event.currentTarget.select(); }}
              onChange={(event) => {
                event.currentTarget.setCustomValidity("");
                setEditing(event.target.value);
              }}
              onBlur={() => commitText()}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || (event.key !== "Enter" && event.key !== "Escape")) return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === "Enter" && parseSliderValue(editing, units) === null) {
                  event.currentTarget.setCustomValidity("Enter a number in the displayed units.");
                  event.currentTarget.reportValidity();
                  return;
                }
                commitText(event.key === "Escape");
                trackRef.current?.focus({ preventScroll: true });
              }}
              className="sg-value ui-num h-[18px] w-[56px] rounded-[4px] bg-[var(--ui-control)] px-1.5 text-right text-[12px] text-[var(--ui-text)] outline-none ring-1 ring-[var(--ui-accent)]"
            />
          ) : (
            <button
              type="button"
              aria-label={`Edit ${ariaLabel ?? label} value`}
              tabIndex={feedback || exposureScale ? 0 : -1}
              disabled={disabled}
              onClick={() => beginEdit()}
              onDoubleClick={reset}
              className={`sg-value ui-num h-[18px] min-w-[44px] rounded-[4px] px-1 text-right text-[12px] transition-colors ${disabled ? "cursor-not-allowed text-[var(--ui-text-3)]" : `hover:bg-white/[0.06] ${changed ? "text-[var(--ui-text)]" : "text-[var(--ui-text-3)]"}`}`}
            >
              {text}
            </button>
          )}
        </div>
        <div
          id={id}
          ref={trackRef}
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={ariaLabel ?? label}
          aria-disabled={disabled ? "true" : undefined}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={safeValue}
          aria-valuetext={text}
          aria-describedby={id + "-keys"}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onLostPointerCapture={onPointerUp}
          onDoubleClick={reset}
          onKeyDown={onKeyDown}
          onKeyUp={onKeyUp}
          className={`sg-track group/track relative h-[16px] touch-none outline-none ${disabled ? "cursor-not-allowed" : "cursor-pointer"}`}
        >

          <div
            className={`sg-slot absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full ${track ? "h-[4px] opacity-80" : "h-[3px] bg-white/[0.09]"}`}
            style={track ? { background: track } : undefined}
          />
          {!track && fillWidth > 0 && (
            <div
              className="sg-fill absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[var(--ui-accent)] opacity-80"
              style={{ left: `${fillLeft}%`, width: `${fillWidth}%` }}
            />
          )}
          {showTick && (
            <div className="sg-neutral absolute top-1/2 h-[7px] w-px -translate-x-1/2 -translate-y-1/2 bg-white/25" style={{ left: `${defaultPct}%` }} />
          )}
          <div
            data-thumb="true"
            className={`sg-cap absolute top-1/2 h-[13px] w-[13px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f5f5f7] shadow-[0_1px_3px_rgba(0,0,0,0.6),0_0_0_0.5px_rgba(0,0,0,0.5)] transition-[transform,box-shadow] duration-150 ${disabled ? "" : "group-hover/track:scale-110 group-focus-visible/track:ring-2 group-focus-visible/track:ring-[var(--ui-accent)]"} ${dragging ? "scale-110" : ""}`}
            style={{
              left: `${pct}%`,
              transitionTimingFunction: "var(--ui-ease)",
              // A changed slider is visible at a glance, even on colored tracks.
              ...(changed && !disabled ? { boxShadow: "0 1px 3px rgba(0,0,0,0.6), 0 0 0 2px var(--ui-accent)" } : {}),
            }}
          />
        </div>
      </div>
      <span hidden id={id + "-keys"}>
        Enter to type a value. Hold Alt for fine adjustments or Shift for larger steps. Backspace resets.
      </span>
      {disabled && disabledHint && showDisabledCaption && (
        <p className="mb-1.5 mt-0.5 text-[10.5px] leading-tight text-[var(--ui-text-3)]">{disabledHint}</p>
      )}
    </div>
  );
}
