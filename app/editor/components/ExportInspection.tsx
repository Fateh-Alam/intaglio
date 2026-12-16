import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconArrowLeft, IconDownload, IconZoomIn } from "@tabler/icons-react";
import { celebrate } from "../after/saveArtwork";
import { saveFile } from "../../lib/platform";
import { useEditorState, type EditorContextValue } from "../hooks/useEditorState";
import styles from "./ExportInspection.module.css";

type FileResult = Awaited<ReturnType<EditorContextValue["renderExportFile"]>>;
const engines: Record<string, string> = { metal: "Metal", webgpu: "WebGPU", webgl: "WebGL" };
const profiles = { srgb: "sRGB", p3: "Display P3", pq: "Rec. 2020 PQ" };

export function ExportInspection({ back }: { back: () => void }) {
  const { renderExportFile, setIsExportModalOpen } = useEditorState();
  // Freeze the recipe that was visible when Preview was pressed. Draft saves
  // and progress notifications must never start a second render.
  const [render] = useState(() => renderExportFile);
  const [file, setFile] = useState<(FileResult & { url: string }) | null>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [zoom, setZoom] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const backButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const job = new AbortController();
    let url: string | undefined;
    backButton.current?.focus();
    const start = window.setTimeout(async () => {
      try {
        const result = await render(undefined, job.signal);
        if (job.signal.aborted) return;
        url = URL.createObjectURL(result.blob);
        setFile({ ...result, url });
      } catch (cause) {
        if (!job.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not prepare the file.");
      }
    }, 0);
    return () => {
      clearTimeout(start);
      job.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [render]);

  useLayoutEffect(() => {
    const panel = viewport.current;
    if (!panel || !zoom) return;
    panel.scrollLeft = (panel.scrollWidth - panel.clientWidth) / 2;
    panel.scrollTop = (panel.scrollHeight - panel.clientHeight) / 2;
  }, [zoom]);

  const save = async () => {
    if (!file || saving) return;
    setSaving(true);
    setError("");
    try {
      if (await saveFile(file.blob, file.filename)) {
        setIsExportModalOpen(false);
        celebrate(file.blob, file.filename);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the file.");
    } finally { setSaving(false); }
  };

  return <div className={styles.cover}>
    <section role="dialog" aria-label="Export preview" aria-modal="true" className={styles.panel}
      onKeyDown={e => {
        if (e.key === "Escape") {
          e.stopPropagation();
          if (!saving) back();
        }
      }}>
      <header>
        <button ref={backButton} type="button" disabled={saving} onClick={back}>
          <IconArrowLeft size={16} />{size || error ? "Settings" : "Cancel"}
        </button>
        <h3>Export preview</h3>
        <div className={styles.scale}>
          <button type="button" disabled={!size} aria-pressed={!zoom} onClick={() => setZoom(false)}>Fit</button>
          <button type="button" disabled={!size} aria-pressed={zoom} onClick={() => setZoom(true)}>
            <IconZoomIn size={15} />100%
          </button>
        </div>
      </header>
      <div ref={viewport} className={styles.viewport} tabIndex={0} data-zoom={zoom}
        onPointerDown={e => {
          if (!zoom || e.pointerType === "touch" || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX + e.currentTarget.scrollLeft, y: e.clientY + e.currentTarget.scrollTop };
        }}
        onPointerMove={e => {
          const current = drag.current;
          if (!current || current.id !== e.pointerId) return;
          e.currentTarget.scrollLeft = current.x - e.clientX;
          e.currentTarget.scrollTop = current.y - e.clientY;
        }}
        onLostPointerCapture={() => { drag.current = null; }}>
        {!size && !error && <span role="status">{file ? "Opening the file…" : "Rendering the full export…"}</span>}
        {file && <>
          {/* Display the real encoded bytes, including colour tags and overlays. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={file.url} alt="Rendered export" draggable={false}
            style={zoom && size ? { width: size.width / window.devicePixelRatio, height: size.height / window.devicePixelRatio } : undefined}
            onLoad={e => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
            onError={() => setError("This device could not display the file. Try a smaller scale.")} />
        </>}
      </div>
      <footer>
        <div aria-live="polite">
          {error && <p role="alert">{error}</p>}
          {file && size && <>
            <strong>{file.blob.type.split("/")[1].toUpperCase()} · {size.width} × {size.height} px</strong>
            <span>{profiles[file.profile]} · {engines[file.renderer]} · {(file.blob.size / 1e6).toFixed(2)} MB</span>
            {file.profile === "pq" && <span>HDR appearance depends on the display and viewer.</span>}
          </>}
        </div>
        <button type="button" className={styles.save} disabled={!size || saving} onClick={() => void save()}>
          <IconDownload size={17} />{saving ? "Saving…" : "Save this file"}
        </button>
      </footer>
    </section>
  </div>;
}
