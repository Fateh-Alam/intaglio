"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HistogramData } from "../../types/editor";
import { measure, COUNTS, type Signal } from "../render/scopeBins";
import { useEditorState } from "../hooks/useEditorState";
import { Button } from "../../ui/Controls";

type Mode = "waveform" | "rgb" | "parade" | "vectorscope" | "histogram";
const guides: Record<Mode, { title: string; help: string }> = {
  waveform: {
    title: "Brightness waveform",
    help: "Read the photo from left to right. Shadows sit low, highlights high. A flat line at the top can mean lost highlight detail.",
  },
  parade: {
    title: "RGB parade",
    help: "Each strip shows one channel from left to right. Compare their heights over a neutral patch to spot a color cast.",
  },
  rgb: {
    title: "RGB waveform",
    help: "The three channels overlap. If just one hits the top, that color can lose detail even when the overall brightness looks fine.",
  },
  vectorscope: {
    title: "Vectorscope",
    help: "Direction shows hue. Distance from the center shows saturation. The gold line marks a reference hue for skin.",
  },
  histogram: {
    title: "RGB histogram",
    help: "Shadows fall on the left and highlights on the right. A tall peak means many pixels share that level in one channel.",
  },
};
const inks = ["#b3e8c2", "#ff5959", "#61ff85", "#629aff"];

function draw(canvas: HTMLCanvasElement, mode: Mode, bins: Uint32Array, hdr = false) {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#101411";
  ctx.fillRect(0, 0, 384, 256);
  ctx.globalCompositeOperation = "screen";
  ctx.strokeStyle = "#ffffff30";
  ctx.lineWidth = 1;
  if (mode === "vectorscope") {
    for (const radius of [32, 64, 96, 120]) {
      ctx.beginPath();
      ctx.arc(192, 128, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(192, 8);
    ctx.lineTo(192, 248);
    ctx.moveTo(72, 128);
    ctx.lineTo(312, 128);
    ctx.stroke();
    ctx.strokeStyle = "#d6a84890";
    ctx.beginPath();
    ctx.moveTo(192, 128);
    ctx.lineTo(133, 23);
    ctx.stroke();
  } else if (mode !== "histogram") {
    for (const level of hdr ? [0, 1, 10, 100, 203, 1000, 4000, 10000] : [0, 25, 50, 75, 100]) {
      const l = (level / 10000) ** (2610 / 16384);
      const y = Math.round(
        255 -
          (hdr ? 255 * ((3424 / 4096 + (2413 / 128) * l) / (1 + (2392 / 128) * l)) ** (2523 / 32) : level * 2.55),
      );
      ctx.fillStyle = "#ffffff20";
      ctx.fillRect(0, y, 384, 1);
      ctx.font = "12px monospace";
      ctx.fillStyle = "#ffffff90";
      ctx.fillText(String(level), 4, Math.max(y - 2, 12));
    }
    if (mode === "parade") {
      ctx.fillStyle = "#ffffff35";
      ctx.fillRect(128, 0, 1, 256);
      ctx.fillRect(256, 0, 1, 256);
    }
  }
  const scale = Math.max(2, Math.log2(1 + bins[COUNTS] / 2048));
  const strength = (n: number) => Math.min(1, 0.12 + Math.log2(n + 1) / scale);
  if (mode === "vectorscope") {
    ctx.fillStyle = inks[0];
    for (let i = 0; i < 16384; i++) {
      const count = bins[131072 + i];
      if (!count) continue;
      ctx.globalAlpha = strength(count);
      ctx.fillRect(64 + (i % 128) * 2, Math.floor(i / 128) * 2, 2, 2);
    }
  } else if (mode === "histogram") {
    const top = Math.log1p(Math.max(1, ...bins.subarray(147456, COUNTS)));
    for (let k = 1; k <= 3; k++) {
      ctx.fillStyle = inks[k];
      ctx.globalAlpha = 0.7;
      for (let v = 0; v < 256; v++) {
        const h = (255 * Math.log1p(bins[147456 + 256 * k + v])) / top;
        ctx.fillRect(v * 1.5, 256 - h, 1.5, h);
      }
    }
  } else {
    for (const k of mode === "waveform" ? [0] : [1, 2, 3]) {
      ctx.fillStyle = inks[k];
      for (let v = 0; v < 256; v++)
        for (let col = 0; col < 128; col++) {
          const count = bins[(k * 256 + v) * 128 + col];
          if (!count) continue;
          ctx.globalAlpha = strength(count);
          if (mode === "parade") ctx.fillRect((k - 1) * 128 + col, 255 - v, 1, 1);
          else ctx.fillRect(col * 3, 255 - v, 3, 1);
        }
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}

export function GradingScopes({ sample }: { sample?: HistogramData["scopeSample"] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("waveform");
  const [pq, setPq] = useState(false);
  const hdr = !!sample?.metal && pq;
  const [signal, setSignal] = useState<Signal>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const revision = useRef(0);
  const editor = useEditorState();
  const { settings, imageSrc, rawSource, gradeGraph } = editor;
  const edit = useMemo(
    () => ({ settings, imageSrc, rawSource, gradeGraph, hdr }),
    [settings, imageSrc, rawSource, gradeGraph, hdr],
  );
  // A redraw can publish new sample bytes without changing the photograph.
  // Pin a requested full check until an actual edit invalidates it.
  const pinned = useRef<typeof edit | null>(null);
  useEffect(() => {
    if (pinned.current === edit) return;
    pinned.current = null;
    const id = ++revision.current;
    if (!sample) return;
    let stale = false;
    void measure(sample, false, hdr)
      .then((result) => {
        if (!stale && id === revision.current) {
          setSignal(result);
          setBusy(false);
          setError("");
        }
      })
      .catch((e) => {
        if (!stale && id === revision.current) {
          setError(String(e));
          setBusy(false);
          setSignal(undefined);
        }
      });
    return () => {
      stale = true;
    };
  }, [sample, edit,hdr]);
  useEffect(() => {
    if (canvas.current && signal) draw(canvas.current, mode, signal.bins, signal.hdr);
  }, [signal, mode]);

  async function check() {
    if (!sample || !editor.imageSrc) return;
    const id = ++revision.current;
    pinned.current = edit;
    setBusy(true);
    setError("");
    try {
      let source = sample;
      if (!sample.metal) {
        const { loadRenderSource } = await import("../render/sourceTexture");
        const { ExportEngine } = await import("../render/ExportEngine");
        const engine = new ExportEngine();
        const texture = await loadRenderSource(editor.imageSrc, editor.rawSource);
        try {
          if (editor.rawSource && (texture.image as { width: number }).width !== editor.rawSource.width)
            throw new Error("The original exceeds this browser’s texture limit.");
          const blob = await engine.exportImage(texture, editor.settings, {
            format: "image/png",
            gradeGraph: editor.gradeGraph,
          });
          const bitmap = await createImageBitmap(blob);
          try {
            const { width, height } = bitmap;
            const c = document.createElement("canvas");
            c.width = width;
            c.height = height;
            const ctx = c.getContext("2d")!;
            ctx.drawImage(bitmap, 0, 0);
            source = { width, height, pixels: new Uint8Array(ctx.getImageData(0, 0, width, height).data.buffer) };
            c.width = c.height = 1;
          } finally {
            bitmap.close();
          }
        } finally {
          texture.dispose();
          engine.dispose();
        }
      }
      const result = await measure(source, true, hdr);
      if (id === revision.current) setSignal(result);
    } catch (e) {
      if (id === revision.current) {
        pinned.current = null;
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (id === revision.current) setBusy(false);
    }
  }
  const bins = signal?.bins;
  return (
    <section aria-label="Color scopes" className="space-y-3">
      <label className="flex items-center justify-between text-xs">
        Scope
        <select
          aria-label="Scope type"
          value={mode}
          onChange={(e) => setMode(e.target.value as Mode)}
          className="rounded bg-[var(--ui-surface)] p-2"
        >
          <option value="waveform">Luma waveform</option>
          <option value="parade">RGB parade</option>
          <option value="rgb">RGB waveform</option>
          <option value="vectorscope">Vectorscope</option>
          <option value="histogram">RGB histogram</option>
        </select>
      </label>
      {sample?.metal && (
        <label className="flex gap-2 text-xs">
          <input
            type="checkbox"
            checked={hdr}
            onChange={(e) => {
              setPq(e.target.checked);
              setSignal(undefined);
              setError("");
              setMode("waveform");
            }}
          />
          HDR · BT.2020 PQ
        </label>
      )}
      <div>
        <h3 className="text-[13px] font-semibold text-[var(--ui-text)]">{guides[mode].title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-[var(--ui-text-2)]">{guides[mode].help}</p>
      </div>
      <canvas
        ref={canvas}
        width={384}
        height={256}
        role="img"
        aria-label={guides[mode].title + " of the edited photo"}
        className="block w-full rounded border border-[var(--ui-line)]"
      />
      {sample && signal && bins ? (
        <>
          <p className="text-[11px] text-[var(--ui-text-3)]" data-scope-engine={signal.backend}>
            {signal.hdr ? "PQ · nits" : "Display-referred"} · {signal.backend} ·{" "}
            {signal.full ? "Full image" : "Sampled preview"} · {bins[COUNTS].toLocaleString()} pixels
          </p>
          <div className="space-y-1 text-xs tabular-nums">
            {(signal.hdr
              ? ["Above 203 nits", "At least 1,000 nits", "At PQ limit · 10,000 nits"]
              : ["Any channel at 255", "Pure black", "Pure white"]
            ).map((label, i) => (
              <div key={label} className="flex justify-between">
                <span>{label}</span>
                <span>{bins[COUNTS + 1 + i].toLocaleString()}</span>
              </div>
            ))}
          </div>
          <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void check()}>
            {busy ? "Checking…" : "Check every pixel"}
          </Button>
          <p className="text-[11px] text-[var(--ui-text-3)]">
            {signal.hdr
              ? "Highest RGB channel before encoding. Reference white is 203 nits."
              : "Counts use the 8-bit SDR image before text and watermarks. Transparent pixels are excluded."}
          </p>
          {error && (
            <p role="alert" className="text-xs">
              {error}
            </p>
          )}
        </>
      ) : (
        <p className="text-xs">
          {error || (sample ? "Reading colour…" : "Open a photo to see its colour signal.")}
        </p>
      )}
    </section>
  );
}
