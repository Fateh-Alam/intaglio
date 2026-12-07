"use client";

import { useEffect, useRef, useState } from "react";

export interface PreparedDownload { blob: Blob; filename: string; finish: (saved: boolean) => void }

export default function MobileFileSave() {
  const [queue, setQueue] = useState<PreparedDownload[]>([]);
  const [error, setError] = useState("");
  const [sharing, setSharing] = useState(false);
  const [url, setUrl] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const item = queue[0];
  useEffect(() => {
    const ready = (event: Event) => {
      event.preventDefault();
      setQueue(current => [...current, (event as CustomEvent<PreparedDownload>).detail]);
    };
    window.addEventListener("etch:file-ready", ready);
    return () => window.removeEventListener("etch:file-ready", ready);
  }, []);
  useEffect(() => {
    if (!item) return;
    const link = URL.createObjectURL(item.blob);
    setUrl(link);
    setError("");
    dialog.current?.showModal();
    return () => {
      // Allow the browser download process to take ownership of the URL.
      setTimeout(() => URL.revokeObjectURL(link), 60_000);
      setUrl("");
    };
  }, [item]);
  function finish(saved: boolean) {
    dialog.current?.close();
    item.finish(saved);
    setQueue(current => current.slice(1));
  }
  if (!item) return null;
  const file = new File([item.blob], item.filename, { type: item.blob.type });
  const canShare = navigator.canShare?.({ files: [file] });
  async function share() {
    setSharing(true);
    try { await navigator.share({ files: [file] }); finish(true); }
    catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") finish(false);
      else setError("Sharing is unavailable. You can still download the file.");
    } finally { setSharing(false); }
  }
  return <dialog ref={dialog} aria-labelledby="prepared-file-title" onCancel={event => { event.preventDefault(); finish(false); }}
    className="m-auto w-[min(90vw,24rem)] rounded-2xl bg-[var(--ui-panel)] p-5 text-[var(--ui-text)] backdrop:bg-black/70">
    <h2 id="prepared-file-title" className="text-lg font-semibold">File ready to save</h2>
    <p className="my-3 break-all text-sm">{item.filename}</p>
    {error && <p role="alert">{error}</p>}
    <div className="flex flex-wrap gap-3">
      {canShare && <button type="button" onClick={share} disabled={sharing} className="ui-focus rounded-lg bg-[var(--ui-accent)] px-3 py-2">Share or save</button>}
      {url && <a href={url} target="_blank" rel="noopener" download={item.filename} onClick={() => setTimeout(() => finish(true), 0)} className="ui-focus rounded-lg bg-white/10 px-3 py-2">Download file</a>}
      <button type="button" onClick={() => finish(false)} disabled={sharing} className="ui-focus px-2">Cancel</button>
    </div>
  </dialog>;
}
