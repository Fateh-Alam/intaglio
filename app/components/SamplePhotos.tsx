"use client";

import { useEffect, useRef, useState } from "react";
import { IconArrowRight, IconX } from "@tabler/icons-react";
import { useEditorState } from "../editor/hooks/useEditorState";
import { isDesktopApp } from "../lib/platform";
import { firebird, samples } from "../lib/samplePhotos";
import styles from "./SamplePhotos.module.css";

export function SamplePhotos({ onFirebird }: { onFirebird: () => void }) {
  const [show, setShow] = useState(() => typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("sample") === "photos");
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("sample") !== "photos") return;
    url.searchParams.delete("sample");
    history.replaceState(history.state, "", url.href);
  }, []);
  return <>
    <button type="button" className={styles.browse + " ui-focus"} onClick={() => setShow(true)} aria-haspopup="dialog">
      <span className={styles.strip}>{samples.map(s => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={s.title} src={s.photo} alt="" />
      ))}</span>
      <span>Browse sample photos</span>
      <IconArrowRight size={16} />
    </button>
    {show && <SamplePicker close={() => setShow(false)} onFirebird={onFirebird} />}
  </>;
}

function CreditLink({ name, url }: { name: string; url: string }) {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);
  if (!isDesktopApp()) return <a target="_blank" rel="noreferrer" href={url}>{name}</a>;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      // WebKit may deny clipboard access. Keep the address available offline.
      setStatus("manual");
    }
  }

  return <>
    <button type="button" className="ui-focus rounded px-1 underline underline-offset-2"
      onClick={() => void copy()}>Copy {name === "Source" ? "source" : name} link</button>
    {status === "copied" && <span role="status"> · Copied</span>}
    {status === "manual" && <input readOnly aria-label={name + " link"} value={url}
      className="mt-1 block w-full rounded bg-black/30 p-2 text-white" onFocus={event => event.currentTarget.select()} />}
  </>;
}

export function SamplePicker({ close, onFirebird }: {
  close: (opened?: boolean) => void;
  onFirebird?: () => void;
}) {
  const { openDroppedFile, cancelRawDecode } = useEditorState();
  const ref = useRef<HTMLDialogElement>(null);
  const job = useRef<AbortController | null>(null);
  const [sample, choose] = useState<(typeof samples)[number]>(samples[0]);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => { job.current?.abort(); el.close(); };
  }, []);
  const cancel = () => {
    job.current?.abort();
    close();
  };
  async function open() {
    if (job.current) return;
    // First launch has a one-click Firebird preview. In the editor every
    // selection must replace the current document through the import path.
    if (sample === firebird && onFirebird) return onFirebird();
    const controller = job.current = new AbortController();
    const { signal } = controller;
    fail("");
    setBusy(true);
    try {
      const response = await fetch(sample.photo, { signal });
      if (!response.ok || response.headers.get("content-type")?.includes("text/html")) throw Error("Missing sample");
      const blob = await response.blob();
      signal.throwIfAborted();
      const name = sample === firebird ? firebird.title : sample.name;
      const file = new File([blob], name, { type: sample.mime, lastModified: 0 });
      signal.addEventListener("abort", cancelRawDecode, { once: true });
      const opened = await openDroppedFile(file);
      signal.removeEventListener("abort", cancelRawDecode);
      if (signal.aborted) return;
      if (opened) close(true);
      else fail("Could not read this photograph. Try again.");
    } catch {
      if (!signal.aborted) fail("Could not load this photo. Try again.");
    } finally {
      if (job.current === controller) { job.current = null; setBusy(false); }
    }
  }
  return <dialog ref={ref} className={styles.picker} aria-label="Sample photos"
    onCancel={e => { e.preventDefault(); cancel(); }} onKeyDown={e => e.stopPropagation()}>
    <header>
      <h2>Sample photos</h2>
      <button type="button" aria-label={busy ? "Cancel loading" : "Close samples"} onClick={cancel}><IconX size={18} /></button>
    </header>
    <div className={styles.body}>
      <div className={styles.choose} role="group" aria-label="Choose a photo">
        {samples.map(item => <button key={item.title} type="button" disabled={busy} aria-pressed={item === sample}
          onClick={() => { choose(item); fail(""); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.photo} alt="" /><span>{item.title}</span>
        </button>)}
      </div>
      <div className={styles.preview}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img key={sample.photo} src={sample.photo} alt={sample.title} />
      </div>
      <div className={styles.details} aria-live="polite">
        <div>
          <h3>{sample.title}</h3>
          <p>{sample.info}</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} disabled={busy} onClick={() => void open()}>
            {busy ? "Opening…" : "Edit photo"}
          </button>
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <p>{sample.tip}</p>
        <small key={sample.photo}>{sample.credit} {sample.url && <CreditLink name="Source" url={sample.url} />}
          {sample.rights && <> · <CreditLink name={sample.rights[0]} url={sample.rights[1]} /></>}
        </small>
      </div>
    </div>
  </dialog>;
}
