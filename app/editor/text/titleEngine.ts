/**
 * Titles and captions: layout and rendering.
 *
 * One function draws titles for the on-screen preview, proofs, batch and
 * export, so what you see is what you save. Layout depends only on a text
 * measurer, which keeps line breaking testable without a browser.
 */
import { cutWidth, firebirdPaths } from "./firebird";
import { dies, drawDie, laminate } from "./dies";
import { hasInk, isBadge } from "./stickers";
import {
  resolveStyle,
  findLook,
  type FontKey,
  type ResolvedStyle,
  type TextCase,
  type TitleDocument,
  type TitleLayer,
} from "./titleModel";

/** Width of `text` in pixels when drawn with the CSS `font`. */
export type Measure = (text: string, font: string) => number;

export const FONT_FAMILIES: Record<Exclude<FontKey, `custom:${string}`>, string> = {
  firebird: '"Bebas Neue"',
  book: "Newsreader",
  display: '"Playfair Display"',
  plex: '"IBM Plex Mono"',
  condensed: '"Bebas Neue"',
  sans: "Inter",
  serif: '"Instrument Serif"',
  mono: '"Geist Mono"',
};

/** Bundled single-weight faces: requesting other weights would make the browser fake bold. */
export const SINGLE_WEIGHT = new Set<FontKey>(["condensed", "serif", "firebird"]);
export function weights(font: FontKey) {
  if (SINGLE_WEIGHT.has(font)) return [400, 400];
  if (font === "plex") return [400, 500];
  if (font === "book") return [300, 500];
  return [font === "display" ? 400 : 100, 900];
}

export function familyFor(font: FontKey): string {
  if (font.startsWith("custom:")) return `"${font.slice(7).replace(/"/g, "")}"`;
  return FONT_FAMILIES[font as keyof typeof FONT_FAMILIES] ?? "Inter";
}

export function fontString(style: Pick<ResolvedStyle, "font" | "weight" | "italic">, px: number): string {
  const [min, max] = weights(style.font);
  const weight = Math.max(min, Math.min(max, Math.round(style.weight)));
  return `${style.italic ? "italic " : ""}${weight} ${Math.max(1, px).toFixed(2)}px ${familyFor(style.font)}, Inter, sans-serif`;
}

export function applyCase(text: string, textCase: TextCase): string {
  if (textCase === "lower") return text.toLocaleLowerCase();
  if (textCase === "upper") return text.toLocaleUpperCase();
  if (textCase === "title")
    return text.replace(
      /(^|[\s\-–—(“"'])(\p{L})/gu,
      (_, lead: string, letter: string) => lead + letter.toLocaleUpperCase(),
    );
  return text;
}

const segmenter =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;
export const graphemes = (text: string): string[] =>
  segmenter ? Array.from(segmenter.segment(text), (part) => part.segment) : Array.from(text);

/** Width including tracking between graphemes (none after the last one). */
export function trackedWidth(text: string, font: string, trackingPx: number, measure: Measure): number {
  if (!text) return 0;
  return measure(text, font) + trackingPx * Math.max(0, graphemes(text).length - 1);
}

export interface Run {
  text: string;
  font: string;
  px: number;
  tracking: number;
  /** Role words in credits ("directed by"): smaller and in the accent color. */
  role: boolean;
  /** Starts a new credit (typed after two or more spaces), so it gets a wider gap. */
  groupStart: boolean;
  glyphs?: { char: string; left: number; width: number }[];
  width: number;
}

/** Space before a run in a credit line: wide between credits, tight between a role and its name. */
export function gapBefore(run: Run, index: number, px: number): number {
  if (index === 0) return 0;
  return run.groupStart ? px * 1.15 : px * 0.34;
}

export interface Line {
  runs: Run[];
  width: number;
  /** Characters on the line, for caption reading-speed rules. */
  chars: number;
}

export interface LayerLayout {
  id: string;
  lines: Line[];
  /** Font size used after fitting, in pixels. */
  px: number;
  lineHeight: number;
  /** Block bounds in pixels. */
  box: { x: number; y: number; width: number; height: number };
  /** Bounds normalized to the image, for hit testing and guides. */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  style: ResolvedStyle;
  typeBox: LayerLayout["box"];
  diameter: number;
  rise: number;
}

/** Caption reading rules (common subtitle guidelines). */
export const CAPTION_MAX_CHARS = 42;
export const CAPTION_MAX_LINES = 2;

// Measure at a fixed size. Small card previews, retina handles and 60 MP
// exports must agree about the exact word at which a line breaks.
function makeRun(text: string, style: ResolvedStyle, px: number, role: boolean, measure: Measure): Run {
  const size = role ? px * 0.52 : px;
  const font = fontString(style, size);
  const reference = fontString(style, 256);
  const joined = /[\u0590-\u0dff\u0e00-\u0fff]/u.test(text);
  const tracking = joined ? 0 : (role ? Math.max(style.tracking, 0.18) : style.tracking) * size;
  const run: Run = { text, font, px: size, tracking, role, groupStart: false, width: 0 };
  if (!joined && (style.font === "firebird" || style.bend)) {
    let left = 0;
    run.glyphs = graphemes(text).map((char) => {
      const units = style.font === "firebird" ? cutWidth(char) : undefined;
      const width =
        char === " " && style.bend
          ? 0.35 * size
          : units === undefined
            ? (measure(char, reference) * size) / 256
            : (units * size) / 100;
      const glyph = { char, left, width };
      left += width + tracking;
      return glyph;
    });
    run.width = Math.max(0, left - tracking);
  } else {
    run.width = (trackedWidth(text, reference, (tracking * 256) / size, measure) * size) / 256;
  }
  return run;
}

/** Greedy word wrap for one paragraph. */
function wrapParagraph(
  paragraph: string,
  style: ResolvedStyle,
  px: number,
  maxWidth: number,
  measure: Measure,
): Line[] {
  const words = paragraph.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [{ runs: [], width: 0, chars: 0 }];

  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && makeRun(candidate, style, px, false, measure).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  lines.push(current);
  return lines.map((text) => {
    const run = makeRun(text, style, px, false, measure);
    return { runs: [run], width: run.width, chars: graphemes(text).length };
  });
}

/** Wrap, then narrow the measure as far as possible without adding lines, so lines come out even. */
function balancedParagraph(
  paragraph: string,
  style: ResolvedStyle,
  px: number,
  maxWidth: number,
  measure: Measure,
): Line[] {
  const greedy = wrapParagraph(paragraph, style, px, maxWidth, measure);
  if (greedy.length < 2) return greedy;
  let low = maxWidth * 0.3;
  let high = maxWidth;
  let best = greedy;
  for (let i = 0; i < 14; i++) {
    const mid = (low + high) / 2;
    const attempt = wrapParagraph(paragraph, style, px, mid, measure);
    if (attempt.length <= greedy.length && attempt.every((line) => line.width <= mid + 0.5)) {
      best = attempt;
      high = mid;
    } else {
      low = mid;
    }
  }
  return best;
}

/** Credits: lowercase words are roles ("directed by"), everything else is a name. Each line fits the measure. */
function creditLines(text: string, style: ResolvedStyle, px: number, measure: Measure): Line[] {
  return text.split("\n").map((raw) => {
    const runs: Run[] = [];
    let chars = 0;
    // Group consecutive words of the same kind so spacing stays even inside a role or a name.
    const tokens = raw.split(/(\s+)/).filter((token) => token.length > 0);
    let buffer = "";
    let bufferRole: boolean | null = null;
    let newGroup = false;
    const flush = () => {
      const trimmed = buffer.trim();
      if (trimmed && bufferRole !== null) {
        const run = makeRun(trimmed.toLocaleUpperCase(), style, px, bufferRole, measure);
        run.groupStart = newGroup && runs.length > 0;
        newGroup = false;
        runs.push(run);
        chars += graphemes(trimmed).length;
      }
      buffer = "";
    };
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        // Two or more spaces separate credits; keep a visible gap between groups.
        if (token.length > 1) {
          flush();
          bufferRole = null;
          newGroup = true;
        } else buffer += token;
        continue;
      }
      const role = /\p{Ll}/u.test(token) && !/\p{Lu}/u.test(token);
      if (bufferRole !== null && role !== bufferRole) flush();
      bufferRole = role;
      buffer += token;
    }
    flush();
    const width = runs.reduce((sum, run, index) => sum + run.width + gapBefore(run, index, px), 0);
    return { runs, width, chars };
  });
}

export function layoutLayer(
  layer: TitleLayer,
  imageWidth: number,
  imageHeight: number,
  measure: Measure,
): LayerLayout {
  const style = resolveStyle(layer);
  // Fit every output at one design size before converting to physical pixels.
  const short = 2000;
  const scale = Math.max(1, Math.min(imageWidth, imageHeight)) / short;
  const cx = layer.x * imageWidth,
    cy = layer.y * imageHeight;
  const badge = isBadge(layer);
  const [ratio, printWidth, printHeight, offset] = dies[layer.cut ?? "none"];
  let diameter = badge ? layer.size * short : 0;
  let px = badge ? (diameter * printHeight) / style.leading : layer.size * short;
  const limit = badge ? diameter * printWidth : (layer.maxWidth * imageWidth) / scale;
  const credits = layer.kind === "credits";
  const text = applyCase(layer.text, credits ? "none" : style.textCase);
  const typeset = () =>
    credits
      ? creditLines(text, style, px, measure)
      : text.split("\n").flatMap((line) => {
          if (!layer.fit && !badge) return balancedParagraph(line, style, px, limit, measure);
          const run = makeRun(line, style, px, false, measure);
          return [{ runs: [run], width: run.width, chars: graphemes(line).length }];
        });
  let lines = typeset();
  const widest = () => lines.reduce((max, line) => Math.max(max, line.width), 0);
  const riseFor = (width: number) =>
    lines.some((line) => line.runs.some((run) => (run.glyphs?.length ?? 0) > 1)) ? style.bend * width * 0.24 : 0;
  const heightFor = () => lines.length * px * style.leading + Math.abs(riseFor(widest()));
  const fit = Math.min(1, limit / Math.max(0.001, widest()), badge ? (diameter * printHeight) / heightFor() : 1);
  if (fit < 1) {
    px *= fit;
    lines = typeset();
  }

  // Keep drawing in physical pixels so shadows and outlines scale too.
  diameter *= scale;
  px *= scale;
  for (const line of lines) {
    line.width *= scale;
    for (const run of line.runs) {
      run.px *= scale;
      run.tracking *= scale;
      run.width *= scale;
      run.font = fontString(style, run.px);
      for (const glyph of run.glyphs ?? []) {
        glyph.left *= scale;
        glyph.width *= scale;
      }
    }
  }
  const lineHeight = px * style.leading;
  const w = widest(),
    h = lines.length * lineHeight,
    rise = riseFor(w);
  const typeBox = {
    x: cx - w / 2 - (layer.cut === "arrow" ? 0.23 * diameter : 0),
    y: cy + offset * diameter - h / 2,
    width: w,
    height: h,
  };
  const slant = Math.abs(Math.tan((style.slant * Math.PI) / 180));
  const height = badge ? diameter : h + Math.abs(rise);
  const width = badge ? ratio * diameter : w + slant * height;
  const box = { x: cx - width / 2, y: cy - height / 2, width, height };
  const a = ((layer.rotation ?? 0) * Math.PI) / 180;
  const dx = (Math.abs(width * Math.cos(a)) + Math.abs(height * Math.sin(a))) / 2;
  const dy = (Math.abs(width * Math.sin(a)) + Math.abs(height * Math.cos(a))) / 2;
  return {
    id: layer.id,
    style,
    px,
    lines,
    lineHeight,
    box,
    typeBox,
    diameter,
    rise,
    bounds: {
      x0: (cx - dx) / imageWidth,
      x1: (cx + dx) / imageWidth,
      y0: (cy - dy) / imageHeight,
      y1: (cy + dy) / imageHeight,
    },
  };
}

/** Caption rule check: characters per line and line count. */
export function captionReport(layout: LayerLayout): { lines: number; longest: number; ok: boolean } {
  const longest = Math.max(0, ...layout.lines.map((line) => line.chars));
  return {
    lines: layout.lines.length,
    longest,
    ok: longest <= CAPTION_MAX_CHARS && layout.lines.length <= CAPTION_MAX_LINES,
  };
}

/* ── Drawing ─────────────────────────────────────────────────────────── */

function withAlpha(color: string, alpha: number): string {
  const value = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const digits =
      hex[1].length === 3
        ? hex[1]
            .split("")
            .map((c) => c + c)
            .join("")
        : hex[1];
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16));
    return `rgba(${r},${g},${b},${alpha})`;
  }
  const rgba = /^rgba?\(([^)]+)\)$/i.exec(value);
  if (rgba) {
    const parts = rgba[1].split(",").map((part) => part.trim());
    const base = parts.length > 3 ? Number(parts[3]) : 1;
    return `rgba(${parts[0]},${parts[1]},${parts[2]},${Math.max(0, Math.min(1, base * alpha))})`;
  }
  return value;
}

type Paint = string | CanvasGradient;
type Piece = { run: Run; x: number; y: number };
const paths = new Map<string, Path2D>();

function drawPiece(g: CanvasRenderingContext2D, piece: Piece, layout: LayerLayout, stroke: boolean) {
  const { run, x, y } = piece;
  g.font = run.font;
  const print = (text: string, left: number, baseline: number) => {
    if (stroke) g.strokeText(text, left, baseline);
    else g.fillText(text, left, baseline);
  };
  if (!run.glyphs) {
    if (!run.tracking) return print(run.text, x, y);
    // Native tracking preserves kerning and ligatures where available.
    if (typeof g.letterSpacing === "string") {
      g.letterSpacing = run.tracking + "px";
      print(run.text, x, y);
      g.letterSpacing = "0px";
      return;
    }
    let cursor = x;
    for (const part of graphemes(run.text)) {
      print(part, cursor, y);
      cursor += g.measureText(part).width + run.tracking;
    }
    return;
  }

  const { style, typeBox, rise } = layout;
  for (const glyph of run.glyphs) {
    if (!glyph.char.trim()) continue;
    const mid = x + glyph.left + glyph.width / 2;
    const u = typeBox.width ? (mid - typeBox.x) / typeBox.width - 0.5 : 0;
    const dy = rise * (4 * u * u - 0.5);
    const angle = Math.atan((8 * rise * u) / Math.max(0.001, typeBox.width));
    const cap = run.px * (style.font === "firebird" ? 0.5 : 0.35);
    g.save();
    g.translate(mid, y - cap + dy);
    g.rotate(angle);
    const letter = glyph.char.toUpperCase();
    // The canvas samples gradients in the local coordinate system at fill
    // time. Convert the line gradient into the glyph's coordinates first.
    const gradient = typeof g.fillStyle !== "string" && !stroke;
    if (style.font === "firebird" && firebirdPaths[letter]) {
      if (!paths.has(letter)) paths.set(letter, new Path2D(firebirdPaths[letter]));
      const path = paths.get(letter)!;
      if (letter === "9") g.rotate(Math.PI);
      g.translate(-glyph.width / 2, -cap);
      const scale = run.px / 100;
      g.scale(scale, scale);
      g.lineWidth /= scale;
      if (gradient) g.fillStyle = inkGradient(g, layout, style.finish === "firebird", 0, 100);
      if (stroke) g.stroke(path);
      else g.fill(path, "evenodd");
    } else {
      if (gradient) g.fillStyle = inkGradient(g, layout, style.finish === "firebird", -cap, cap);
      print(glyph.char, -glyph.width / 2, cap);
    }
    g.restore();
  }
}

function leftFor(align: TitleLayer["align"], box: LayerLayout["box"], width: number) {
  return box.x + (align === "left" ? 0 : (box.width - width) * (align === "right" ? 1 : 0.5));
}

function inkGradient(
  g: CanvasRenderingContext2D,
  layout: LayerLayout,
  fire: boolean,
  top?: number,
  bottom?: number,
) {
  const { typeBox: b, style } = layout;
  const grad = g.createLinearGradient(0, top ?? b.y, 0, bottom ?? b.y + b.height);
  if (fire) {
    grad.addColorStop(0, style.color === "#ff5725" ? "#ff8251" : style.edge);
    grad.addColorStop(0.09, style.color);
    grad.addColorStop(1, style.color === "#ff5725" ? "#f43a14" : style.color);
  } else {
    grad.addColorStop(0, style.color);
    grad.addColorStop(1, style.secondary);
  }
  return grad;
}

export function drawLayer(g: CanvasRenderingContext2D, layer: TitleLayer, layout: LayerLayout) {
  if (layer.opacity <= 0) return;
  // Apply opacity to the finished print once, even when it has many ink
  // passes. On the tiled JPEG path this buffer is only one band high.
  if (layer.opacity < 1) {
    const plane = document.createElement("canvas");
    plane.width = g.canvas.width;
    plane.height = g.canvas.height;
    try {
      const surface = plane.getContext("2d");
      if (!surface) throw new Error("Could not allocate the lettering buffer.");
      surface.setTransform(g.getTransform());
      drawLayer(surface, { ...layer, opacity: 1 }, layout);
      g.save();
      g.resetTransform();
      g.globalAlpha *= layer.opacity;
      g.drawImage(plane, 0, 0);
      g.restore();
    } finally {
      plane.width = plane.height = 1;
    }
    return;
  }
  const { box, style, px, lineHeight, diameter, typeBox: b } = layout;
  const cx = box.x + box.width / 2,
    cy = box.y + box.height / 2;
  g.save();
  g.globalAlpha = Math.min(1, Math.max(0, layer.opacity));
  g.translate(cx, cy);
  g.rotate(((layer.rotation ?? 0) * Math.PI) / 180);
  if (diameter) drawDie(g, layer, diameter, style.color);
  g.save();
  g.transform(1, 0, Math.tan((style.slant * Math.PI) / 180), 1, 0, 0);
  g.translate(-cx, -cy);
  g.lineJoin = "round";
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  const pieces: Piece[] = [];
  layout.lines.forEach((line, index) => {
    let x = leftFor(layer.align, b, line.width);
    const y = b.y + (index + 0.5) * lineHeight;
    if (style.plate > 0 && line.width) {
      g.fillStyle = withAlpha(style.plateColor, style.plate);
      g.beginPath();
      g.roundRect(x - px * 0.38, y - px * 0.72, line.width + px * 0.76, px * 1.44, px * 0.12);
      g.fill();
    }
    line.runs.forEach((run, i) => {
      x += gapBefore(run, i, px);
      pieces.push({ run, x, y: y + run.px * (style.font === "firebird" ? 0.5 : 0.35) });
      x += run.width;
    });
  });

  const pass = (paint: Paint, line = 0, dx = 0, dy = 0, accent = false) => {
    g.save();
    g.translate(dx * px, dy * px);
    if (line) {
      g.lineWidth = px * line;
      g.strokeStyle = paint;
    }
    for (const piece of pieces) {
      g.fillStyle = accent && piece.run.role ? style.accent : paint;
      drawPiece(g, piece, layout, !!line);
    }
    g.restore();
  };
  const coat = (paint: Paint, line: number, dx: number, dy: number) => {
    pass(paint, line, dx, dy);
    pass(paint, 0, dx, dy);
  };

  if (style.glow > 0) {
    g.save();
    g.shadowColor = withAlpha(style.glowColor, 0.4 + style.glow * 0.6);
    g.shadowBlur = px * (0.35 + style.glow * 0.9);
    for (let i = 0; i < (style.glow > 0.5 ? 2 : 1); i++) pass(withAlpha(style.glowColor, style.glow * 0.5));
    g.restore();
  }

  const depth = style.depth;
  const fire = style.finish === "firebird";
  if (fire) {
    coat("#1c1818", 0.07, (-depth * 5) / 9, depth);
    coat(style.secondary, 0.05, -depth / 3, (depth * 5) / 9);
    coat(style.edge, 0.05, 0, 0);
  } else if (style.finish === "vinyl") {
    coat(style.secondary, 0.23, depth * 0.36, depth * 0.78);
    coat(style.edge, 0.21, 0, 0);
  } else if (style.finish === "echo") {
    pass(style.edge, 0, -depth * 1.5, depth * 1.5);
    pass(style.secondary, 0, -depth * 0.75, depth * 0.75);
  } else if (style.finish === "lift") {
    coat(style.edge, 0.045, depth * 0.72, depth * 1.12);
    for (let i = 8; i > 0; i--) pass(style.secondary, 0, (depth * 0.62 * i) / 8, (depth * i) / 8);
  }
  g.save();
  if (style.shadow > 0) {
    g.shadowColor = withAlpha(style.shadowColor, style.shadow);
    g.shadowBlur = px * 0.16 * (1 + style.shadow);
    g.shadowOffsetY = px * 0.05 * style.shadow;
  }
  const hollow = style.finish === "hollow";
  if (hollow || style.outline > 0) {
    pass(hollow ? style.color : style.outlineColor, Math.max(0.012, style.outline * 2 || 0.034));
    g.shadowColor = "transparent";
  }
  if (style.finish === "glitch" && depth > 0) {
    // Keep the breaks locked to the letterforms across scales and JPEG
    // strips. A narrow pair of misregistered inks peeks out on both sides.
    pass(style.edge, 0, -depth * 0.86, depth * 0.55);
    pass(style.secondary, 0, depth * 0.86, -depth * 0.45);
    const bands = [
      [0.3, 0.37, 1.85],
      [0.61, 0.65, -1.4],
      [0.71, 0.79, -2.1],
    ];
    const margin = px * 2 + Math.abs(layout.rise);
    for (let slice = -1; slice < bands.length; slice++) {
      g.save();
      g.beginPath();
      if (slice === -1) g.rect(b.x - margin, b.y - margin, b.width + margin * 2, b.height + margin * 2);
      for (let row = 0; row < layout.lines.length; row++) {
        bands.forEach(([top, bottom], i) => {
          if (slice === -1 || i === slice)
            g.rect(
              b.x - margin,
              b.y + (row + top) * lineHeight,
              b.width + margin * 2,
              (bottom - top) * lineHeight,
            );
        });
      }
      g.clip("evenodd");
      const shift = slice === -1 ? 0 : bands[slice][2] * depth;
      if (shift) pass(shift > 0 ? style.secondary : style.edge, 0, shift * 1.45);
      pass(style.color, 0, shift, 0, true);
      g.restore();
    }
  } else if (!hollow)
    pass(fire || style.finish === "gradient" ? inkGradient(g, layout, fire) : style.color, 0, 0, 0, true);
  g.restore();
  g.restore();
  if (diameter) laminate(g, layer.cut!, diameter);
  g.restore();
}

/** Letterbox bar height in pixels for a cinema ratio, or 0 when the frame is already that wide. */
export function matteBar(width: number, height: number, ratio: number): number {
  if (ratio <= 0 || width / height >= ratio) return 0;
  return (height - width / ratio) / 2;
}

/** Draw the whole title document: scrim, cinema matte, then layers in order. Returns layouts for hit testing. */
export function drawTitles(
  ctx: CanvasRenderingContext2D,
  document: TitleDocument,
  width: number,
  height: number,
): LayerLayout[] {
  const measure: Measure = (text, font) => {
    ctx.font = font;
    return ctx.measureText(text).width;
  };
  const visible = document.layers.filter(hasInk);

  if (document.scrim > 0) {
    const lead = visible.find((layer) => layer.kind === "title") ?? visible[0];
    const color = lead ? findLook(lead.look, lead.kind).scrimColor : "#000000";
    const gradient = ctx.createLinearGradient(0, height, 0, height * 0.45);
    gradient.addColorStop(0, withAlpha(color, Math.min(0.92, document.scrim * 0.9)));
    gradient.addColorStop(0.55, withAlpha(color, document.scrim * 0.35));
    gradient.addColorStop(1, withAlpha(color, 0));
    ctx.save();
    ctx.fillStyle = gradient;
    ctx.fillRect(0, height * 0.45, width, height * 0.55);
    ctx.restore();
  }

  const bar = matteBar(width, height, document.matte.ratio);
  if (bar > 0) {
    ctx.save();
    ctx.fillStyle = withAlpha(document.matte.color, document.matte.opacity);
    ctx.fillRect(0, 0, width, bar);
    ctx.fillRect(0, height - bar, width, bar);
    ctx.restore();
  }

  return visible.map((layer) => {
    const layout = layoutLayer(layer, width, height, measure);
    drawLayer(ctx, layer, layout);
    return layout;
  });
}

/** Layout without drawing, for hit testing and on-photo handles. */
export function layoutTitles(
  document: TitleDocument,
  width: number,
  height: number,
  measure: Measure,
): LayerLayout[] {
  return document.layers.filter(hasInk).map((layer) => layoutLayer(layer, width, height, measure));
}

/** Request the actual glyphs before measuring. The bundled faces have
 * separate unicode-range subsets, and a space loads only one of them. */
export async function loadTitleFonts(doc: TitleDocument, watermark = "", includeTrack = false) {
  if (typeof document === "undefined" || !document.fonts) return;
  const samples = new Map<string, string[]>();
  const add = (font: string, sample: string) => {
    const list = samples.get(font) ?? [];
    list.push(sample);
    samples.set(font, list);
  };
  if (watermark) add("600 16px Inter", watermark);
  for (const layer of doc.layers) {
    if (!layer.enabled) continue;
    const style = resolveStyle(layer);
    const font = fontString(style, 32);
    const casing = layer.kind === "credits" ? "upper" : style.textCase;
    add(font, applyCase(layer.text, casing));
    if (includeTrack && layer.cues) for (const cue of layer.cues) add(font, applyCase(cue.text, casing));
    if (layer.cut === "seal" || layer.cut === "aperture" || layer.cut === "ticket") {
      add(layer.cut === "ticket" ? "600 16px Inter" : "750 16px Inter", layer.rim ?? "SILVERGRAIN");
    }
  }
  await Promise.all(
    Array.from(samples, ([font, texts]) => {
      const glyphs = Array.from(new Set(texts.join(" "))).join("") || " ";
      return document.fonts.load(font, glyphs).catch(() => []);
    }),
  );
}
