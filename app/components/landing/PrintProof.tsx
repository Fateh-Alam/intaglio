"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useAppLinks } from "../../lib/useAppLinks";
import { TileRenderer } from "./TileRenderer";
import type { Proof } from "./proofs";

export function PrintProof({ selection, list, dismiss }: {
  selection: Proof; list: Proof[]; dismiss: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const engine = useRef<TileRenderer | null>(null);
  const [position, setPosition] = useState(() => list.indexOf(selection));
  const [split, setSplit] = useState(38);
  const [print, setPrint] = useState<{ id: string; url: string | null }>();
  const tile = list[position];
  const links = useAppLinks();
  const ready = print?.id === tile.id;
  const url = ready ? print?.url : null;
  const close = () => {
    dialog.current?.close();
    dismiss();
  };
  const turn = (step: number) => setPosition(index => (index + step + list.length) % list.length);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    // Use a separate surface only while inspecting, so long thumbnail
    // queues never delay a requested print.
    const renderer = new TileRenderer(640, 800);
    engine.current = renderer;
    return () => {
      modal.close();
      renderer.dispose();
      engine.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      void engine.current?.render(tile.settings).then(result => {
        if (!cancelled) setPrint({ id: tile.id, url: result });
      });
    });
    return () => { cancelled = true; cancelAnimationFrame(frame); };
  }, [tile]);

  return <dialog ref={dialog} className="sg-print-comparison" aria-labelledby="sg-proof-title"
    onCancel={close} onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="sg-proof-mat">
      <div className="sg-proof-head">
        <div aria-live="polite">
          <p className="sg-kicker">{tile.group} · {position + 1} / {list.length}</p>
          <h3 id="sg-proof-title">{tile.name}</h3>
        </div>
        <button type="button" onClick={close} aria-label="Close proof">×</button>
      </div>
      <div className="sg-proof-window" style={{ "--split": split + "%" } as CSSProperties}>
        {/* Both images are local. The processed image is a WebGL data URL. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo.jpg" alt="Firebird, original" width={640} height={800} />
        {url && <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="sg-proof-result" src={url} width={640} height={800} alt={"Firebird with " + tile.name} />
          <i aria-hidden />
        </>}
        <input type="range" aria-label="Original photograph" disabled={!url} min={0} max={100} value={split}
          aria-valuetext={split + "% original, " + (100 - split) + "% " + tile.name}
          onChange={event => setSplit(event.target.valueAsNumber)} />
      </div>
      <div className="sg-proof-controls">
        {list.length > 1 && <button type="button" onClick={() => turn(-1)} aria-label="Previous proof">←</button>}
        <p>{url ? "Original　↔　Developed" : ready ? "Original only. The preview needs WebGL." : "Developing…"}</p>
        {list.length > 1 && <button type="button" onClick={() => turn(1)} aria-label="Next proof">→</button>}
      </div>
      <div className="sg-proof-links">
        <a className="sg-button" href={links.guide + "#" + tile.id}>Read the guide</a>
        <a className="sg-button sg-button-primary" href={links.sample + tile.id}>Practise on Firebird</a>
      </div>
    </div>
  </dialog>;
}
