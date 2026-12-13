"use client";

import { useEffect, useState } from "react";
import * as THREE from "three";
import { DEFAULT_SETTINGS } from "../editor/pageTypes";
import { IntaglioRenderer } from "../editor/render/IntaglioRenderer";
import { markPhotoTexture } from "../editor/render/sourceTexture";
import type { EditorSettings } from "../types/editor";
import { auditControls, type AuditControl } from "./auditControls";

const W = 240;
const H = 120;
const STEPS = 9;

/** Grey ramp, saturated hue sweep, pastel hue sweep, then dark ground with specular points. */
function chart(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  for (let x = 0; x < W; x++) {
    const t = x / (W - 1);
    const v = Math.round(t * 255);
    c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 1, 30);
    c.fillStyle = `hsl(${t * 360},90%,50%)`; c.fillRect(x, 30, 1, 30);
    c.fillStyle = `hsl(${t * 360},35%,65%)`; c.fillRect(x, 60, 1, 30);
    const d = Math.round(8 + t * 56);
    c.fillStyle = `rgb(${d},${d - 2},${d - 4})`; c.fillRect(x, 90, 1, 30);
  }
  // A repeatable low-contrast patch for noise reduction. The ramps and
  // specular points alone contain no fine noise a denoiser should remove.
  for (let y = 96; y < 114; y++) for (let x = 42; x < 68; x++) {
    const v = 90 + ((x * 17 + y * 11 + x * y * 5) % 15) - 7;
    c.fillStyle = `rgb(${v},${v},${v})`;
    c.fillRect(x, y, 1, 1);
  }
  c.fillStyle = "#ffffff";
  for (const x of [30, 80, 130, 180, 220]) { c.beginPath(); c.arc(x, 105, 3, 0, Math.PI * 2); c.fill(); }
  return canvas;
}

export interface Metrics { invAt: number[]; luma: number; chroma: number; warm: number; magenta: number; greyChroma: number; inversions: number; levels: number; clipHi: number; clipLo: number; edge: number }

function measure(p: Uint8ClampedArray): Metrics {
  let luma = 0, chroma = 0, warm = 0, magenta = 0, greyChroma = 0, clipHi = 0, clipLo = 0, edge = 0;
  for (let i = 0; i < p.length; i += 4) {
    const r = p[i], g = p[i + 1], b = p[i + 2];
    luma += 0.2126 * r + 0.7152 * g + 0.0722 * b;
    chroma += Math.max(r, g, b) - Math.min(r, g, b);
    warm += r - b; magenta += (r + b) / 2 - g;
    if (r >= 254 && g >= 254 && b >= 254) clipHi++;
    if (r <= 1 && g <= 1 && b <= 1) clipLo++;
  }
  const n = p.length / 4;
  // Grey band, centre row: neutrality, tonal order and distinct levels.
  const row = 15 * W * 4;
  const levels = new Set<number>();
  let inversions = 0, prev = -1;
  const invAt: number[] = [];
  for (let x = 0; x < W; x++) {
    const i = row + x * 4;
    const y = 0.2126 * p[i] + 0.7152 * p[i + 1] + 0.0722 * p[i + 2];
    greyChroma += Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]);
    if (prev >= 0 && y < prev - 2.5) { inversions++; invAt.push(x); }
    prev = Math.max(prev, y); levels.add(Math.round(y));
  }
  // Local contrast (detail energy) across the pastel band.
  for (let y = 61; y < 89; y++) for (let x = 1; x < W - 1; x++) {
    const i = (y * W + x) * 4;
    edge += Math.abs(2 * p[i + 1] - p[i - 3] - p[i + 5]);
  }
  return { invAt, luma: luma / n, chroma: chroma / n, warm: warm / n, magenta: magenta / n, greyChroma: greyChroma / W, inversions, levels: levels.size, clipHi: clipHi / n, clipLo: clipLo / n, edge: edge / (28 * (W - 2)) };
}

/** 99.5th-percentile per-pixel change: catches local effects a frame mean hides. */
const peakDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  const d: number[] = [];
  for (let i = 0; i < a.length; i += 4) d.push(Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])));
  d.sort((x, y) => x - y);
  return d[Math.floor(d.length * 0.995)];
};

const meanDiff = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let s = 0;
  for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  return s / (a.length / 4) / 3;
};

export interface ControlReport { id: string; group: string; label: string; values: number[]; diffs: number[]; steps: number[]; peaks: number[]; metrics: Metrics[]; ms: number; findings: string[] }

function analyse(control: AuditControl, values: number[], diffs: number[], steps: number[], peaks: number[], metrics: Metrics[], neutral: Metrics): string[] {
  const out: string[] = [];
  const at = values.findIndex((v) => Math.abs(v - control.initial) < 1e-9);
  if (control.neutralAtInitial !== false && at >= 0 && diffs[at] > 0.02) out.push(`not neutral at its start value (${control.initial}): differs by ${diffs[at].toFixed(2)} levels`);
  if (Math.max(...peaks) < 4 && control.neutralAtInitial !== false) out.push(`no visible effect anywhere in its range (max change ${Math.max(...diffs).toFixed(2)} levels)`);
  if (control.neutralAtInitial === false && Math.max(...peaks) < 4) out.push(`moving it changes nothing visible (peak pixel change ${Math.max(...peaks)} levels across its whole range)`);
  // Response should grow as the value moves away from neutral.
  if (control.neutralAtInitial !== false && at >= 0) {
    for (const dir of [-1, 1]) {
      let last = 0;
      for (let i = at + dir; i >= 0 && i < values.length; i += dir) {
        if (diffs[i] + 0.35 < last) { out.push(`response reverses toward ${dir > 0 ? "max" : "min"} (at ${values[i].toFixed(3)}: ${diffs[i].toFixed(2)} < ${last.toFixed(2)})`); break; }
        last = Math.max(last, diffs[i]);
      }
    }
  }
  // Discontinuities: one step far larger than its neighbours.
  const sorted = [...steps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const jump = Math.max(...steps);
  if (jump > 6 && jump > median * 6) out.push(`jumps abruptly between ${values[steps.indexOf(jump)].toFixed(3)} and ${values[steps.indexOf(jump) + 1].toFixed(3)} (${jump.toFixed(1)} levels vs typical ${median.toFixed(1)})`);
  const lo = metrics[0], hi = metrics[metrics.length - 1];
  const dir = (key: Exclude<keyof Metrics, "invAt">, sign: 1 | -1, name: string) => {
    if ((hi[key] - lo[key]) * sign <= 0.25) out.push(`wrong or no direction: ${name} ${lo[key].toFixed(1)} → ${hi[key].toFixed(1)} from min to max`);
  };
  if (control.expect === "luma+") dir("luma", 1, "brightness");
  if (control.expect === "luma-") dir("luma", -1, "brightness");
  if (control.expect === "chroma+") dir("chroma", 1, "colourfulness");
  if (control.expect === "warm+") dir("warm", 1, "warmth (R−B)");
  if (control.expect === "magenta+") dir("magenta", 1, "magenta (R+B)/2−G");
  if (control.keepsGreysNeutral) {
    const worst = Math.max(...metrics.map((m) => m.greyChroma));
    if (worst > neutral.greyChroma + 3) out.push(`tints neutral greys (grey chroma ${neutral.greyChroma.toFixed(1)} → ${worst.toFixed(1)})`);
  }
  const inv = Math.max(...metrics.map((m) => m.inversions));
  if (control.expect !== "geometry" && control.group !== "Film stocks" && !control.group.startsWith("Effects") && inv > neutral.inversions) out.push(`reverses tonal order on the grey ramp (${inv} inversions at input ${metrics.map((m, i) => m.invAt.length ? `${values[i].toFixed(2)}→x${m.invAt.slice(0, 4).join(",")}` : "").filter(Boolean).join(" ")})`);
  const crushed = Math.min(...metrics.map((m) => m.levels));
  if (["Light", "Film physics", "Presence"].includes(control.group) && crushed < neutral.levels * 0.35) out.push(`crushes the grey ramp to ${crushed} distinct levels (neutral ${neutral.levels})`);
  return out;
}

export async function runEngineAudit(onProgress?: (done: number, total: number) => void): Promise<{ neutral: Metrics; reports: ControlReport[]; thumbnails: Record<string, string[]> }> {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setSize(W, H, false);
  const texture = markPhotoTexture(new THREE.CanvasTexture(chart()));
  const graph = new IntaglioRenderer();
  const read = document.createElement("canvas");
  read.width = W; read.height = H;
  const rc = read.getContext("2d", { willReadFrequently: true })!;
  const render = (settings: EditorSettings) => {
    graph.render({ renderer, sourceTexture: texture, settings, target: null, width: W, height: H });
    rc.clearRect(0, 0, W, H);
    rc.drawImage(canvas, 0, 0);
    return rc.getImageData(0, 0, W, H).data;
  };
  const neutralPixels = render(DEFAULT_SETTINGS);
  const neutral = measure(neutralPixels);
  const reports: ControlReport[] = [];
  const thumbnails: Record<string, string[]> = {};
  const controls = auditControls();
  for (const [index, control] of controls.entries()) {
    const values = Array.from({ length: STEPS }, (_, i) => control.min + (control.max - control.min) * (i / (STEPS - 1)));
    if (!values.some((v) => Math.abs(v - control.initial) < 1e-9)) { values.push(control.initial); values.sort((a, b) => a - b); }
    const started = performance.now();
    const frames: Uint8ClampedArray[] = [];
    const thumbs: string[] = [];
    let error: string | null = null;
    try {
      for (const value of values) {
        frames.push(new Uint8ClampedArray(render({ ...DEFAULT_SETTINGS, ...control.patch(value) })));
        if (value === values[0] || value === values[values.length - 1]) thumbs.push(read.toDataURL("image/webp", 0.7));
      }
    } catch (caught) { error = caught instanceof Error ? caught.message : String(caught); }
    const ms = (performance.now() - started) / values.length;
    if (error || frames.length !== values.length) {
      reports.push({ id: control.id, group: control.group, label: control.label, values, diffs: [], steps: [], peaks: [], metrics: [], ms, findings: [`render failed: ${error}`] });
    } else {
      const diffs = frames.map((f) => meanDiff(f, neutralPixels));
      const steps = frames.slice(1).map((f, i) => meanDiff(f, frames[i]));
      const metrics = frames.map(measure);
      const base = frames[Math.max(0, values.findIndex((v) => Math.abs(v - control.initial) < 1e-9))];
      const peaks = frames.map((f) => peakDiff(f, base));
      const gl = renderer.getContext();
      const findings = analyse(control, values, diffs, steps, peaks, metrics, neutral);
      if (gl.isContextLost()) findings.push("graphics context lost during sweep");
      reports.push({ id: control.id, group: control.group, label: control.label, values, diffs, steps, peaks, metrics, ms, findings });
    }
    thumbnails[control.id] = thumbs;
    onProgress?.(index + 1, controls.length);
    if (index % 8 === 0) await new Promise((r) => setTimeout(r, 0));
  }
  texture.dispose();
  renderer.dispose();
  return { neutral, reports, thumbnails };
}

declare global { interface Window { __engineAudit?: Awaited<ReturnType<typeof runEngineAudit>>; } }

export default function EngineAudit() {
  const [progress, setProgress] = useState<[number, number]>([0, 0]);
  const [result, setResult] = useState<Awaited<ReturnType<typeof runEngineAudit>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    runEngineAudit((d, t) => setProgress([d, t])).then((r) => { window.__engineAudit = r; setResult(r); }).catch((e) => setError(String(e)));
  }, []);
  if (error) return <pre data-testid="audit-error" style={{ color: "#f88", padding: 24 }}>{error}</pre>;
  if (!result) return <p style={{ padding: 24, color: "#ccc", fontFamily: "ui-monospace" }}>Sweeping {progress[0]}/{progress[1]} controls…</p>;
  const flagged = result.reports.filter((r) => r.findings.length);
  return (
    <main data-testid="audit-done" style={{ padding: 24, color: "#ddd", font: "13px ui-monospace, monospace", background: "#0b0b0c", minHeight: "100vh" }}>
      <h1 style={{ fontSize: 18 }}>Engine audit: {result.reports.length} controls, {flagged.length} flagged</h1>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <tbody>
          {result.reports.map((r) => (
            <tr key={r.id} style={{ borderTop: "1px solid #222", background: r.findings.length ? "#2a1414" : undefined }}>
              <td style={{ padding: 4, width: 140, color: "#888" }}>{r.group}</td>
              <td style={{ padding: 4, width: 200 }}>{r.label}</td>
              <td style={{ padding: 4 }}>{(result.thumbnails[r.id] ?? []).map((src, i) => // eslint-disable-next-line @next/next/no-img-element -- data URLs from the sweep
                <img key={i} src={src} alt="" width={120} height={60} style={{ marginRight: 4 }} />)}</td>
              <td style={{ padding: 4, width: 70 }}>{r.ms.toFixed(1)}ms</td>
              <td style={{ padding: 4, color: r.findings.length ? "#ff9d8a" : "#7fd18b" }}>{r.findings.join("; ") || "ok"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
