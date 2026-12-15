"use client";
import React, { useEffect, useRef } from "react";
import type { HistogramData } from "../../types/editor";
import { drawLayer, drawTitles, layoutLayer, loadTitleFonts } from "./titleEngine";
import { DEFAULT_TITLES, type TitleDocument, type TitleLayer } from "./titleModel";

export function gradedPhoto(sample: HistogramData["scopeSample"]) {
  if (!sample) return;
  const { pixels, width, height } = sample;
  const image = document.createElement("canvas");
  image.width = width;
  image.height = height;
  const buffer = new Uint8ClampedArray(width * height * 4);
  // The Metal and WebGL scopes both supply the edited crop bottom up.
  for (let y = 0; y < height; y++)
    buffer.set(pixels.subarray((height - 1 - y) * width * 4, (height - y) * width * 4), y * width * 4);
  image.getContext("2d")?.putImageData(new ImageData(buffer, width, height), 0, 0);
  return image;
}

export function Print({ doc, photo, aspect }: { doc: TitleDocument; photo?: HTMLCanvasElement; aspect: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    let cancelled = false;
    void loadTitleFonts(doc).then(() => {
      const g = c.getContext("2d");
      if (!g || cancelled) return;
      c.width = Math.max(1, Math.round(520 * Math.min(aspect, 1)));
      c.height = Math.max(1, Math.round(520 * Math.min(1, 1 / aspect)));
      if (photo) g.drawImage(photo, 0, 0, c.width, c.height);
      const layoutHeight = c.width / aspect;
      g.scale(1, c.height / layoutHeight);
      drawTitles(g, doc, c.width, layoutHeight);
    });
    return () => {
      cancelled = true;
    };
  }, [aspect, photo, doc]);
  return <canvas aria-hidden ref={ref} />;
}

/** Reuse the actual printing paths for stickers, type proofs and ink swatches. */
export function Specimen({
  layer,
  aspect = 1,
  ratio = 1,
  padding = 0.8,
  miniature = false,
}: {
  layer: TitleLayer;
  aspect?: number;
  ratio?: number;
  padding?: number;
  miniature?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    // A full line compressed into a 45px row reads as a hairline. Show the
    // first two glyphs at type-sample size, retaining intact sticker designs.
    const compact = miniature && !layer.fit && (!layer.cut || layer.cut === "none");
    const text = compact ? Array.from(layer.text.trim()).slice(0, 2).join("") || "Aa" : layer.text;
    const proof = { ...layer, text, x: 0.5, y: 0.5, enabled: true };
    let cancelled = false;
    void loadTitleFonts({ ...DEFAULT_TITLES, layers: [proof] }).then(() => {
      const g = c.getContext("2d");
      if (!g || cancelled) return;
      c.width = miniature ? 120 : ratio > 2 ? 720 : 384;
      c.height = Math.round(c.width / ratio);
      const w = 1000,
        h = w / aspect;
      const layout = layoutLayer(proof, w, h, (s, font) => {
        g.font = font;
        return g.measureText(s).width;
      });
      const b = layout.bounds;
      const fit =
        padding * Math.min(c.width / Math.max(1, w * (b.x1 - b.x0)), c.height / Math.max(1, h * (b.y1 - b.y0)));
      g.translate(c.width / 2, c.height / 2);
      g.scale(fit, fit);
      g.translate(-w / 2, -h / 2);
      drawLayer(g, proof, layout);
    });
    return () => {
      cancelled = true;
    };
  }, [layer, ratio, aspect, padding, miniature]);
  return <canvas ref={ref} aria-hidden />;
}

export function hexValue(value: string) {
  if (/^#[a-f0-9]{6}$/i.test(value)) return value;
  const parts = value.match(/[\d.]+/g);
  if (!parts || parts.length < 3) return "#ffffff";
  return (
    "#" +
    parts
      .slice(0, 3)
      .map((n) => Number(n).toString(16).padStart(2, "0"))
      .join("")
  );
}
export function darkInk(value: string) {
  const rgb = parseInt(hexValue(value).slice(1), 16);
  return (rgb >> 16) * 0.213 + ((rgb >> 8) & 255) * 0.715 + (rgb & 255) * 0.072 < 128;
}

export function Ink({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const hex = hexValue(value);
  return (
    <label className="type-ink">
      <span>{label}</span>
      <code>{hex.toUpperCase()}</code>
      <span className="type-dot" style={{ backgroundColor: hex }}>
        <input type="color" value={hex} aria-label={label} onChange={(e) => onChange(e.target.value)} />
      </span>
    </label>
  );
}
