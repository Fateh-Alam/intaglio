"use client";

import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconArrowsMaximize, IconChevronDown, IconX } from "@tabler/icons-react";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "../shell/useShell";
import { PROOF_PARAMETERS, type ProofKey } from "./proofParameters";
import { createProofRequest, renderProofs } from "./proofRenderer";
import "./proofs.css";

const keys = Object.keys(PROOF_PARAMETERS) as ProofKey[];

function ProofMark() {
  return <svg width="20" height="15" viewBox="0 0 20 15" fill="currentColor" aria-hidden>
    <path d="M0 3h4v9H0z" opacity=".35" />
    <path d="M6 1h6v13H6z" />
    <path d="M14 2h4l2 2v9h-6z" opacity=".64" />
  </svg>;
}

/** Opening the fold is the only way a slider edit can start a proof request. */
export function InlineProofs() {
  const { isProofSheetOpen } = useEditorState();
  const { panelsHidden } = useShell();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const fold = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => {
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!fold.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
    };
  }, [open]);

  if (open && (isProofSheetOpen || panelsHidden)) setOpen(false);

  return (
    <div className="sg-proof-fold" ref={fold} onKeyDown={event => {
      if (open && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }}>
      <button type="button" className="sg-proof-toggle" ref={toggle} aria-expanded={open}
        aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
        <ProofMark /> Proofs <IconChevronDown size={13} stroke={2.2} aria-hidden />
      </button>
      {open && <ProofSession id={id} close={close} inline />}
    </div>
  );
}

/** Regular File → Proof sheet remains available independently of the fold. */
export function ProofSheetModal() {
  const { isProofSheetOpen, setIsProofSheetOpen } = useEditorState();
  return isProofSheetOpen ? <ProofSession close={() => setIsProofSheetOpen(false)} /> : null;
}

function ProofSession({ id, inline = false, close }: { id?: string; inline?: boolean; close: () => void }) {
  const { settings, imageSrc, rawSource, rawDevelop, rawProgress, gradeGraph, textOverlay, watermark, commitSettings } = useEditorState();
  const { setPreview, preview, cropDraft, compare } = useShell();
  const source = useMemo(() => ({ settings, imageSrc, rawSource, rawDevelop, rawProgress, gradeGraph, textOverlay, watermark, cropDraft, compare }),
    [settings, imageSrc, rawSource, rawDevelop, rawProgress, gradeGraph, textOverlay, watermark, cropDraft, compare]);
  const [request, setRequest] = useState(() => createProofRequest(source, "brightness"));
  const { key, candidates } = request;
  const { name } = PROOF_PARAMETERS[key];
  const [full, setFull] = useState(!inline);
  const [sheetSelection, setSheetSelection] = useState<number | null>(null);
  const [frames, setFrames] = useState<Record<number, string>>({});
  const [failed, setFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const held = useRef<number | null>(null);

  const stale = request.source !== source;
  const current = candidates.findIndex(candidate => candidate.current);
  const audition = candidates.findIndex(candidate => !candidate.current && candidate.settings === preview);
  const index = full ? sheetSelection ?? current : audition >= 0 ? audition : current;
  const selected = candidates[index];
  const blocked = cropDraft ? "Apply or cancel your crop before comparing proofs."
    : !full && compare === "before" ? "Leave Before view to preview proofs on the photo." : request.issue;
  const ready = !blocked && !failed && Object.keys(frames).length === candidates.length;
  const unit = key === "brightness" ? " EV" : "";

  // The render cache belongs to this one request. Enlarging the sheet,
  // auditioning, histogram updates and focus changes never re-run it.
  useEffect(() => {
    if (blocked || stale) return;
    return renderProofs(request,
      (i, url) => setFrames(previous => ({ ...previous, [i]: url })),
      () => setFailed(true),
    );
  }, [blocked, request, stale]);

  useLayoutEffect(() => {
    if (stale) close();
  }, [stale, close]);

  useLayoutEffect(() => {
    if (full || blocked || failed) return;
    return () => {
      // A look, history step or another tool may already own the preview.
      setPreview(value => candidates.some(c => !c.current && c.settings === value) ? null : value);
    };
  }, [full, candidates, blocked, failed, setPreview]);

  useLayoutEffect(() => {
    const sheet = dialog.current;
    if (!sheet) return;
    sheet.showModal();
    return () => sheet.close();
  }, [full]);

  useLayoutEffect(() => {
    if (!full) strip.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus({ preventScroll: true });
  }, [full]);

  function changeVariable(next: ProofKey) {
    setFrames({});
    held.current = null;
    setFailed(false);
    setSheetSelection(null);
    setRequest(createProofRequest(source, next));
  }

  function choose(i: number, pin: boolean) {
    if (stale || failed || blocked || !frames[i]) return;
    if (full) {
      setSheetSelection(i);
    } else {
      if (pin) held.current = i;
      setPreview(candidates[i].current ? null : candidates[i].settings);
    }
  }

  function apply() {
    if (stale || !ready || !selected || selected.current) return;
    commitSettings({ [key]: selected.value }, `${name} proof ${selected.label}${unit}`);
    close();
  }

  function navigate(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) apply();
      return;
    }
    const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
    const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
    if (!forward && !backward && event.key !== "Home" && event.key !== "End") return;
    event.preventDefault();
    const count = candidates.length;
    const next = event.key === "Home" ? 0 : event.key === "End" ? count - 1
      : (index + (forward ? 1 : -1) + count) % count;
    if (!frames[next]) return;
    choose(next, true);
    strip.current?.querySelectorAll("button")[next]?.focus();
  }

  if (stale) return null;
  const variable = (
    <label className="sg-proof-variable">
      <select value={key} aria-label="Proof sheet variable" onChange={event => changeVariable(event.target.value as ProofKey)}>
        {keys.map(k => <option key={k} value={k}>{PROOF_PARAMETERS[k].name}</option>)}
      </select>
      <IconChevronDown size={13} stroke={2} aria-hidden />
    </label>
  );

  const comparison = (
    <>
      {blocked || failed ? (
        <div className="sg-proof-message" role="status">
          {blocked ?? "Couldn’t render these proofs. Your edit is unchanged."}
          {failed && <button type="button" onClick={() => changeVariable(key)}>Try again</button>}
        </div>
      ) : (
        <>
          {key === "grain" && <p className="sg-proof-message">Center detail · Zoom to 100% to judge grain on the photo.</p>}
          <div className="sg-proof-strip" role="radiogroup" aria-label={`${name} proofs`} ref={strip}
            style={{ "--sg-proof-count": candidates.length } as React.CSSProperties}
            aria-busy={!ready} onKeyDown={navigate}>
            {candidates.map(({ current: original, value, label }, i) => (
              <button type="button" role="radio" key={value} tabIndex={i === index ? 0 : -1}
                aria-current={original} aria-checked={i === index} aria-disabled={!frames[i]}
                aria-label={`${original ? "Current" : "Preview"} ${name} ${label}${unit}`}
                onPointerEnter={event => {
                  if (!full && event.pointerType !== "touch" && event.buttons === 0) choose(i, false);
                }}
                onClick={() => choose(i, true)}>
                <span className="sg-proof-frame">
                  {frames[i] && (
                    // Generated object URLs stay local to this comparison.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={frames[i]} className={key === "grain" ? "sg-proof-detail" : undefined} alt="" draggable={false} />
                  )}
                </span>
                <span className="sg-proof-number">{label}{full && unit}</span>
                <span className="sg-proof-original">{original ? "Current" : i === index ? "Preview" : ""}</span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className="sg-proof-actions">
        <span role="status">
          {blocked || failed ? "" : !ready ? "Rendering…" : candidates.length === 1 ? "At maximum"
            : selected.current ? "Choose a proof" : `${selected.label}${unit}`}
        </span>
        <button type="button" onClick={close}>Cancel</button>
        <button type="button" className="sg-proof-apply" onClick={apply} disabled={!ready || selected?.current}>Apply</button>
      </div>
    </>
  );

  if (!full) return (
    <div id={id} className="sg-proof-inline" onPointerLeave={event => {
      if (event.pointerType !== "touch" && audition >= 0) choose(held.current ?? current, false);
    }}>
      <div className="sg-proof-header">
        {variable}
        <button type="button" aria-label="Full proof sheet" aria-haspopup="dialog" onClick={() => {
          setSheetSelection(index);
          setFull(true);
        }}>
          <IconArrowsMaximize size={15} stroke={1.8} aria-hidden /><span>Full sheet</span>
        </button>
      </div>
      {comparison}
    </div>
  );

  return (
    <dialog id={id} ref={dialog} aria-labelledby="proof-sheet-title" className="sg-proof-dialog"
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => event.stopPropagation()}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="sg-proof-sheet ui-scroll">
        <div className="sg-proof-header">
          <div>
            <span><ProofMark /> Proof sheet · Whole photo</span>
            <h3 id="proof-sheet-title">Select Variation</h3>
          </div>
          {variable}
          <button type="button" aria-label="Close proof sheet" onClick={close}><IconX size={18} aria-hidden /></button>
        </div>
        {comparison}
      </div>
    </dialog>
  );
}
