import type { TitleDocument, TitleLayer } from "./titleModel";

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const timestamp = (seconds: number) => {
  const ms = Math.round(seconds * 1000);
  const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
  return (
    two(ms / 3600000) +
    ":" +
    two((ms / 60000) % 60) +
    ":" +
    two((ms / 1000) % 60) +
    "," +
    String(ms % 1000).padStart(3, "0")
  );
};
export const toSrt = (cues: Cue[]) =>
  cues
    .map((c, i) => [i + 1, timestamp(c.start) + " --> " + timestamp(c.end), c.text.trim()].join("\n"))
    .join("\n\n") + "\n";

export function parseSrt(data: string): Cue[] {
  const parts = data
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n[ \t]*\n/);
  const time = (value: string) => {
    const m = /^(\d{1,3}):([0-5]\d):([0-5]\d)[,.](\d{3})$/.exec(value);
    if (!m) throw new Error("Use SRT timecodes such as 00:00:02,500.");
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
  };
  const cues: Cue[] = [];
  for (const block of parts) {
    const lines = block.split("\n");
    if (/^\d+$/.test(lines[0].trim())) lines.shift();
    const range = lines
      .shift()
      ?.trim()
      .split(/\s*-->\s*/);
    const text = lines.join("\n").trim();
    if (!range || range.length !== 2 || !text)
      throw new Error("Check subtitle " + (cues.length + 1) + " for a missing time or line.");
    const start = time(range[0]),
      end = time(range[1]);
    if (start >= end || (cues.at(-1)?.end ?? 0) > start)
      throw new Error("Cue " + (cues.length + 1) + " must follow the previous cue and have a positive duration.");
    cues.push({ start, end, text });
  }
  return cues;
}

// The chosen cue is also the editable still caption. Editing it anywhere
// (including on the canvas) updates the track on the next read.
export function readCues(layer: TitleLayer): Cue[] {
  return (layer.cues ?? []).map((c, i) => (i === (layer.selectedCue ?? 0) ? { ...c, text: layer.text } : c));
}
export function setCues(cues: Cue[], index: number): Partial<TitleLayer> {
  return { cues, selectedCue: index, ...(cues.length ? { text: cues[index].text } : {}), enabled: true };
}
export function atTime(doc: TitleDocument, seconds: number): TitleDocument {
  return {
    ...doc,
    layers: doc.layers.map((l) => {
      if (!l.enabled || !l.cues?.length) return l;
      const i = l.cues.findIndex((c) => seconds >= c.start && seconds < c.end);
      // A frame has no use for the full SRT in the raster cache key.
      if (i < 0) return { ...l, cues: [], enabled: false };
      return { ...l, cues: [], text: i === (l.selectedCue ?? 0) ? l.text : l.cues[i].text };
    }),
  };
}
export const SUBTITLE_PREVIEW = "silvergrain:subtitle-preview";

export function trackEnd(doc?: TitleDocument) {
  return (doc?.layers ?? []).reduce((end, l) => (l.enabled ? Math.max(end, l.cues?.at(-1)?.end ?? 0) : end), 0);
}
