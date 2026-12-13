// Pixel operations for a new copy of an original. Coordinates are normalized
// to the uncropped frame so previews and full-resolution output agree.
export const tools = {
  heal: "Healing & cloning",
  separate: "Frequency separation",
  blur: "Depth lens blur",
  perspective: "Perspective",
  negative: "Film negative",
  merge: "Exposure merge",
  stack: "Focus stack",
};
export type Tool = keyof typeof tools;
export type Point = { x: number; y: number };
export type Stroke = { source: Point; points: Point[]; radius: number; heal: boolean; opacity: number };
export type Frame = { width: number; height: number; data: Uint8ClampedArray };
export type PhotoPixels = Uint8ClampedArray | Uint16Array;
export type PhotoFrame = { width: number; height: number; data: PhotoPixels };
export type Depth = { width: number; height: number; data: Uint8Array };
export const initial = {
  radius: 0.009,
  texture: 1.1,
  colour: 1,
  light: 0,
  focus: 0.65,
  aperture: 2.8,
  blades: 0,
  bloom: 0.2,
  mono: false,
  gamma: 1,
  base: null as Point | null,
  points: [] as Point[],
  strokes: [] as Stroke[],
  spacing: 2,
  align: true,
  deghost: false,
};
export type Options = typeof initial;
export function checkBudget(tool: Tool, w: number, h: number, count: number, high: boolean, extra = 0) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 || w * h > 48e6)
    throw Error("This copy exceeds the 48 MP working limit.");
  const bytes = high ? 8 : 4;
  // One output, working planes (stack has two scores, two indices and
  // two filters), plus decoded sources. Warping is one frame at a time.
  const scratch = tool === "stack" ? 18 : tool === "separate" ? 12 : tool === "merge" ? 10 : 5;
  if (count > 9 || w * h * (bytes * (count + 1) + scratch) + extra > 1024 ** 3)
    throw Error("This set is too large for a local copy. Try fewer frames or smaller photos.");
}

const byte = (x: number) => Math.min(255, Math.max(0, Math.round(x)));
const peak = (d: PhotoPixels) => d instanceof Uint16Array ? 65535 : 255;
const code = (x: number, max: number) => Math.max(0, Math.min(max, Math.round(x)));
const display = (x: number, max: number) =>
  code(max * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055), max);
const tables = new Map<number, Float32Array>();
function linearTable(max: number) {
  let table = tables.get(max);
  if (!table) {
    table = Float32Array.from({ length: max + 1 }, (_, i) =>
      i / max <= 0.04045 ? i / max / 12.92 : ((i / max + 0.055) / 1.055) ** 2.4);
    tables.set(max, table);
  }
  return table;
}

// RAW development supplies linear RGB, while the tools use encoded sRGB.
export function fromLinearRaw({ width, height, pixels }: { width: number; height: number; pixels: Uint16Array }) {
  if (pixels.length !== width * height * 3) throw Error("Incomplete RAW development.");
  const table = Uint16Array.from({ length: 65536 }, (_, i) => display(i / 65535, 65535));
  const data = new Uint16Array(width * height * 4);
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
    data[j] = table[pixels[i]];
    data[j + 1] = table[pixels[i + 1]];
    data[j + 2] = table[pixels[i + 2]];
    data[j + 3] = 65535;
  }
  return { width, height, data };
}

export function promote(frame: PhotoFrame): PhotoFrame {
  if (frame.data instanceof Uint16Array) return frame;
  const data = new Uint16Array(frame.data.length);
  for (let i = 0; i < data.length; i++) data[i] = frame.data[i] * 257;
  return { ...frame, data };
}

const light = (d: PhotoPixels, i: number) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
const clamp = (i: number, n: number) => Math.max(0, Math.min(n - 1, i));
const px = (p: Point, w: number, h: number) => 4 * (Math.round(p.x * (w - 1)) + w * Math.round(p.y * (h - 1)));

// Sliding box in two passes with repeated boundary pixels and constant time per pixel.
function smooth(a: Float32Array, w: number, h: number, r: number, b: Float32Array) {
  // Fractional coverage on the two outer taps avoids whole-pixel jumps
  // when fine adjustments are made on a reduced preview.
  const whole = Math.floor(r), fraction = r - whole;
  for (const horizontal of [true, false]) {
    const [from, to, n, lines, step, jump] = horizontal
      ? ([a, b, w, h, 1, w] as const)
      : ([b, a, h, w, w, 1] as const);
    for (let i = 0; i < lines; i++) {
      const origin = i * jump;
      let value = 0;
      for (let k = -whole; k <= whole; k++) value += from[origin + clamp(k, n) * step];
      for (let j = 0; j < n; j++) {
        const next = from[origin + clamp(j + whole + 1, n) * step];
        const rim = fraction ? fraction * (next + from[origin + clamp(j - whole - 1, n) * step]) : 0;
        to[origin + j * step] = (value + rim) / (2 * r + 1);
        value += next - from[origin + clamp(j - whole, n) * step];
      }
    }
  }
  return a;
}

function separate({ data: d, width: w, height: h }: PhotoFrame, o: Options) {
  const out = d.slice(),
    max = peak(d),
    scratch = new Float32Array(w * h),
    base = new Float32Array(w * h),
    luma = new Float32Array(w * h);
  const r = o.radius * Math.min(w, h) * 0.58;
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < base.length; i++) base[i] = d[4 * i + c];
    for (let k = 0; k < 3; k++) smooth(base, w, h, r, scratch);
    const weight = [0.2126, 0.7152, 0.0722][c];
    for (let i = 0; i < base.length; i++) luma[i] += base[i] * weight;
    for (let i = 0; i < base.length; i++) {
      const v = 4 * i + c;
      // Keep the low band as float until the last sum, including negative detail.
      base[i] = o.colour * base[i] + o.texture * (d[v] - base[i]) + o.light * (max * 64 / 255);
    }
    // Repeat the cheap filter when saturation differs so no signed detail clips.
    if (o.colour === 1) for (let i = 0; i < base.length; i++) out[i * 4 + c] = code(base[i], max);
  }
  if (o.colour !== 1)
    for (let c = 0; c < 3; c++) {
      for (let i = 0; i < base.length; i++) base[i] = d[4 * i + c];
      for (let k = 0; k < 3; k++) smooth(base, w, h, r, scratch);
      for (let i = 0; i < base.length; i++)
        out[4 * i + c] = code(luma[i] + o.colour * (base[i] - luma[i]) +
          o.texture * (d[4 * i + c] - base[i]) + o.light * (max * 64 / 255), max);
    }
  return out;
}

function negative({ data: d, width: w, height: h }: PhotoFrame, o: Options) {
  const out = d.slice(),
    max = peak(d),
    linear = linearTable(max),
    hist = new Uint32Array(max + 1);
  for (let c = 0; c < 3; c++) {
    hist.fill(0);
    let n = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i + 3]) {
        hist[d[i + c]]++;
        n++;
      }
    const quantile = (q: number) => {
      let sum = 0;
      for (let i = 0; i <= max; i++) if ((sum += hist[i]) >= q * n) return i;
      return max;
    };
    let clearCode = quantile(0.998);
    if (o.base) {
      // A dust speck or one hot scanner pixel should not recolour the scan.
      // The small patch scales with the photo and ignores transparent borders.
      const center = px(o.base, w, h) / 4, cx = center % w, cy = Math.floor(center / w);
      const radius = Math.min(5, Math.max(1, Math.round(0.0025 * Math.min(w, h))));
      const patch: number[] = [];
      for (let y = Math.max(0, cy - radius); y <= Math.min(h - 1, cy + radius); y++)
        for (let x = Math.max(0, cx - radius); x <= Math.min(w - 1, cx + radius); x++) {
          const i = 4 * (y * w + x);
          if (d[i + 3]) patch.push(d[i + c]);
        }
      if (!patch.length) throw Error("Choose an opaque patch of clear film.");
      clearCode = patch.sort((a, b) => a - b)[Math.floor(patch.length / 2)];
    }
    const clear = linear[clearCode];
    const dense = linear[quantile(0.002)];
    const lut = new Uint16Array(max + 1);
    // Remove the orange base in optical density space before normalizing.
    const density = (x: number) => Math.log((clear + 0.0003) / (x + 0.0003));
    for (let i = 0; i <= max; i++)
      lut[i] = code(max * Math.max(0, density(linear[i]) / Math.max(0.01, density(dense))) ** (1 / o.gamma), max);
    for (let i = 0; i < d.length; i += 4) out[i + c] = lut[d[i + c]];
  }
  if (o.mono) for (let i = 0; i < out.length; i += 4) out[i] = out[i + 1] = out[i + 2] = Math.round(light(out, i));
  return out;
}
function retouch({ data: d, width: w, height: h }: PhotoFrame, o: Options) {
  const out = d.slice(),
    max = peak(d),
    coverage = new Uint8Array(w * h);
  for (const stroke of o.strokes) {
    const start = stroke.points[0];
    if (!start || stroke.opacity <= 0) continue;
    const r = Math.max(1, stroke.radius * Math.min(w, h)),
      dx = Math.round((stroke.source.x - start.x) * (w - 1)),
      dy = Math.round((stroke.source.y - start.y) * (h - 1));
    // Estimate a local colour correction for every dab, discarding extreme
    // differences where the ring crosses a scratch or an isolated highlight.
    // Read only the original so a long stroke cannot feed back into itself.
    const diff = [0, 0, 0];
    const ring = stroke.heal ? Array.from({ length: 48 }, (_, k) => ({
      x: r * Math.cos(k * Math.PI / 24), y: r * Math.sin(k * Math.PI / 24),
    })) : [];
    const residuals = [new Float32Array(48), new Float32Array(48), new Float32Array(48)];
    function match(cx: number, cy: number) {
      let samples = 0;
      for (const tap of ring) {
        const x = Math.round(cx + tap.x), y = Math.round(cy + tap.y);
        if (x < 0 || x >= w || y < 0 || y >= h || x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
        const i = 4 * (x + y * w), j = i + 4 * (dx + dy * w);
        if (!d[i + 3] || !d[j + 3]) continue;
        for (let c = 0; c < 3; c++) residuals[c][samples] = d[i + c] - d[j + c];
        samples++;
      }
      const skip = Math.floor(samples / 6);
      for (let c = 0; c < 3; c++) {
        const channel = residuals[c].subarray(0, samples).sort();
        let sum = 0;
        for (let k = skip; k < samples - skip; k++) sum += channel[k];
        diff[c] = sum / Math.max(1, samples - 2 * skip);
      }
    }
    let last = start;
    for (const p of stroke.points) {
      const steps = Math.max(1, Math.ceil(Math.hypot((p.x - last.x) * w, (p.y - last.y) * h) / (0.33 * r)));
      for (let s = 1; s <= steps; s++) {
        const cx = (last.x + ((p.x - last.x) * s) / steps) * (w - 1),
          cy = (last.y + ((p.y - last.y) * s) / steps) * (h - 1);
        if (stroke.heal) match(cx, cy);
        for (let y = Math.max(0, -dy, Math.floor(cy - r)); y <= Math.min(h - 1, h - 1 - dy, cy + r); y++)
          for (let x = Math.max(0, -dx, Math.floor(cx - r)); x <= Math.min(w - 1, w - 1 - dx, cx + r); x++) {
            const index = y * w + x;
            const a = byte(
              255 * stroke.opacity * Math.min(1, (1 - Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / r) * 3),
            );
            const before = coverage[index];
            if (a <= before) continue;
            const t = (a - before) / (255 - before),
              dest = index * 4,
              src = dest + 4 * (dx + dy * w);
            for (let c = 0; c < 3; c++)
              out[dest + c] = code(out[dest + c] + (d[src + c] + diff[c] - out[dest + c]) * t, max);
            coverage[index] = a;
          }
      }
      last = p;
    }
    coverage.fill(0);
  }
  return out;
}

// Inverse homography from a rectangular destination to four clockwise guides.
export function rectify({ data: d, width: w, height: h }: PhotoFrame, points: Point[]) {
  if (points.length !== 4) throw Error("Mark four corners clockwise, starting at the top left.");
  for (let i = 0; i < 4; i++) {
    const a = points[i],
      b = points[(i + 1) % 4],
      c = points[(i + 2) % 4];
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) < 0.0001)
      throw Error("The guides cross or are too close. Start at the top left and go clockwise.");
  }
  const [a, b, c, e] = points,
    dx = b.x - c.x,
    dy = b.y - c.y,
    ex = e.x - c.x,
    ey = e.y - c.y;
  const u = a.x - b.x + c.x - e.x,
    v = a.y - b.y + c.y - e.y;
  const g = (u * ey - v * ex) / (dx * ey - dy * ex),
    k = (v * dx - u * dy) / (dx * ey - dy * ex);
  const out = d.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = x / Math.max(1, w - 1),
        t = y / Math.max(1, h - 1),
        r = 1 + g * s + k * t;
      const fx = clamp(((a.x * (1 - s - t) + b.x * (1 + g) * s + e.x * (1 + k) * t) / r) * (w - 1), w);
      const fy = clamp(((a.y * (1 - s - t) + b.y * (1 + g) * s + e.y * (1 + k) * t) / r) * (h - 1), h);
      const ix = Math.floor(fx),
        iy = Math.floor(fy),
        rx = fx - ix,
        ry = fy - iy;
      const i = 4 * (iy * w + ix),
        j = i + (ix + 1 < w ? 4 : 0),
        down = iy + 1 < h ? w * 4 : 0;
      for (let ch = 0; ch < 4; ch++)
        out[4 * (y * w + x) + ch] = Math.round(
          (d[i + ch] * (1 - rx) + d[j + ch] * rx) * (1 - ry) +
          (d[i + ch + down] * (1 - rx) + d[j + ch + down] * rx) * ry);
    }
  return out;
}
function lens({ width: w, height: h, data: d }: PhotoFrame, o: Options, map?: Depth) {
  if (
    !map ||
    map.data.length !== map.width * map.height ||
    Math.abs((map.width * h) / (map.height * w) - 1) > 0.015
  )
    throw Error("Load a grayscale map with the same proportions as this photo.");
  const max = peak(d),
    linear = linearTable(max),
    n = 40,
    dx = new Float32Array(n),
    dy = new Float32Array(n),
    out = d.slice(),
    field = new Uint8Array(w * h);
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996323,
      theta = Math.PI / Math.max(o.blades, 1);
    const radius = Math.sqrt(i / n) * (o.blades ? Math.cos(theta) / Math.cos((a % (2 * theta)) - theta) : 1);
    dx[i] = Math.cos(a) * radius;
    dy[i] = Math.sin(a) * radius;
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      field[y * w + x] =
        map.data[Math.floor(((y + 0.5) / h) * map.height) * map.width + Math.floor(((x + 0.5) / w) * map.width)];
  const maxR = (Math.min(w, h) * 0.058) / o.aperture;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        z = field[i],
        r = maxR * Math.abs(z / 255 - o.focus);
      if (r < 0.55) continue;
      let red = 0,
        green = 0,
        blue = 0,
        weight = 0;
      for (let k = 0; k < n; k++) {
        const p = clamp(Math.round(y + r * dy[k]), h) * w + clamp(Math.round(x + r * dx[k]), w);
        // Stop in-focus foreground detail from bleeding into distant lights.
        const gap = field[p] - z;
        if (gap > 12 || !d[4 * p + 3]) continue;
        const a = 1 / (1 + gap * gap * 0.0004);
        const cr = linear[d[4 * p]],
          cg = linear[d[4 * p + 1]],
          cb = linear[d[4 * p + 2]];
        // Increase the weight of bright aperture samples. Normalizing by
        // that same weight spreads local light without blowing out a flat sky.
        const gain = a * (1 + o.bloom * 10 * Math.max(0, Math.max(cr, cg, cb) - 0.64));
        red += cr * gain;
        green += cg * gain;
        blue += cb * gain;
        weight += gain;
      }
      if (weight) {
        // Fade the first subpixel of defocus in smoothly as the focus
        // distance crosses the selected plane.
        const mix = Math.min(1, (r - 0.55) / 0.95);
        const keep = 1 - mix * mix * (3 - 2 * mix);
        const spread = (1 - keep) / weight;
        out[i * 4] = display(linear[d[i * 4]] * keep + red * spread, max);
        out[i * 4 + 1] = display(linear[d[i * 4 + 1]] * keep + green * spread, max);
        out[i * 4 + 2] = display(linear[d[i * 4 + 2]] * keep + blue * spread, max);
      }
    }
  return out;
}
function stack(frames: PhotoFrame[], radius: number) {
  const { width: w, height: h, data } = frames[0],
    out = data.slice();
  // A soft transition between the sharpest and second-sharpest frame
  // prevents seams from isolated Laplacian spikes.
  const best = new Float32Array(w * h),
    next = new Float32Array(w * h),
    top = new Uint8Array(w * h),
    second = new Uint8Array(w * h);
  const sharp = new Float32Array(w * h), scratch = new Float32Array(w * h);
  frames.forEach(({ data: d }, index) => {
    sharp.fill(0);
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x,
          j = i * 4;
        if (!d[j+3] || !d[j-1] || !d[j+7] || !d[j+3-4*w] || !d[j+3+4*w]) continue;
        sharp[i] =
          (4 * light(d, j) - light(d, j - 4) - light(d, j + 4) - light(d, j - 4 * w) - light(d, j + 4 * w)) ** 2;
      }
    smooth(sharp, w, h, radius * Math.min(w, h), scratch);
    for (let i = 0; i < best.length; i++) {
      if (!d[4 * i + 3]) continue;
      if (sharp[i] > best[i]) {
        next[i] = best[i];
        second[i] = top[i];
        best[i] = sharp[i];
        top[i] = index;
      } else if (sharp[i] > next[i]) {
        next[i] = sharp[i];
        second[i] = index;
      }
    }
  });
  for (let i = 0; i < best.length; i++) {
    const a = 1 / (1 + (next[i] / Math.max(best[i], 1e-9)) ** 3);
    for (let c = 0; c < 3; c++)
      out[4 * i + c] = Math.round(a * frames[top[i]].data[4 * i + c] + (1 - a) * frames[second[i]].data[4 * i + c]);
  }
  return out;
}

export function runTool(tool: Tool, frames: PhotoFrame[], o: Options, depth?: Depth) {
  const frame = frames[0];
  if (
    !frame ||
    frames.some(
      (f) => f.width !== frame.width || f.height !== frame.height || f.data.length !== 4 * f.width * f.height,
    )
  )
    throw Error("Use aligned photos with matching dimensions.");
  if ((tool === "stack" || tool === "merge") && frames.length < 2)
    throw Error("Add at least one more aligned photo.");
  switch (tool) {
    case "heal":
      return retouch(frame, o);
    case "perspective":
      return rectify(frame, o.points);
    case "separate":
      return separate(frame, o);
    case "negative":
      return negative(frame, o);
    case "blur":
      return lens(frame, o, depth);
    case "stack":
      return stack(frames.some(f => f.data instanceof Uint16Array) ? frames.map(promote) : frames, o.radius);
    case "merge":
      return merge(frames, o.spacing, false, o.deghost);
  }
}

// Radiance relative to the middle exposure. Resolve bright clipping with
// the darker frames, weight deep shadows toward the longer exposures.
export function merge(frames: PhotoFrame[], spacing: number, pq: boolean, deghost = false) {
  if (frames.some(f => f.data instanceof Uint16Array)) frames = frames.map(promote);
  const max = peak(frames[0].data), linear = linearTable(max);
  const score = (f: PhotoFrame) => {
    let s = 0;
    let n = 0;
    for (let i = 0; i < f.data.length; i += 4 * 37) {
      if (!f.data[i + 3]) continue;
      s += light(f.data, i);
      n++;
    }
    return s / Math.max(1, n);
  };
  const ordered = frames.map((f) => ({ ...f, mean: score(f) })).sort((a, b) => a.mean - b.mean);
  const exposures = ordered.map((_, i) => 2 ** (((ordered.length - 1) * 0.5 - i) * spacing));
  const { width: w, height: h, data } = frames[0];
  const out = pq ? new Uint8ClampedArray(h * (w * 6 + 1)) : data.slice();
  const lut = pq
    ? Uint16Array.from({ length: 65536 }, (_, i) => {
        const y = (i / 65535) ** (2610 / 16384);
        return Math.round(65535 * ((3424 / 4096 + (2413 / 128) * y) / (1 + (2392 / 128) * y)) ** (2523 / 32));
      })
    : null;
  const rgb = [0, 0, 0], weights = new Float32Array(ordered.length);
  const ref = ordered.findIndex(f => f.data === data);
  const luminance = (pixels: PhotoPixels, i: number) =>
    0.2126 * linear[pixels[i]] + 0.7152 * linear[pixels[i + 1]] + 0.0722 * linear[pixels[i + 2]];
  let j = 0;
  for (let i = 0; i < data.length; i += 4) {
    const refLight = deghost ? luminance(data, i) * exposures[ref] : 0;
    for (let k = 0; k < ordered.length; k++) {
      const pixels = ordered[k].data;
      weights[k] = pixels[i + 3] / max;
      // A moving light can also cross a nearly black background. The noise
      // floor in the denominator protects dim detail without skipping shadows.
      // Clipped highlights still need another exposure for recovery.
      if (deghost && k !== ref && data[i + 3] && light(data, i) < max * 0.95) {
        const y = luminance(pixels, i) * exposures[k];
        const error = Math.abs(y - refLight) / (0.01 + y + refLight);
        weights[k] *= clamp((0.43 - error) / 0.24, 2);
      }
    }
    for (let c = 0; c < 3; c++) {
      let sum = 0, weight = 0, fallback = ref;
      for (let k = 0; k < ordered.length; k++) {
        if (!weights[k]) continue;
        const s = ordered[k].data[i + c],
          a = weights[k] * Math.max(0, Math.min(s - max * 2 / 255, max * 252 / 255 - s));
        sum += a * linear[s] * exposures[k];
        weight += a;
        if (s > max / 2 ? k < fallback : k > fallback) fallback = k;
      }
      rgb[c] = weight ? sum / weight : linear[ordered[fallback].data[i + c]] * exposures[fallback];
    }
    if (lut) {
      if (i % (w * 4) === 0) out[j++] = 0;
      const [r, g, b] = rgb;
      const store = (v: number) => {
        const bits = lut[Math.min(65535, Math.round(65535 * 0.0203 * v))];
        out[j++] = bits >>> 8;
        out[j++] = bits & 255;
      };
      store(0.627404 * r + 0.329283 * g + 0.043313 * b);
      store(0.069097 * r + 0.919541 * g + 0.011362 * b);
      store(0.016391 * r + 0.088013 * g + 0.895596 * b);
    } else {
      const gain = 1 / (1 + Math.max(...rgb));
      for (let c = 0; c < 3; c++) out[i + c] = display(rgb[c] * gain, max);
      out[i + 3] = data[i + 3];
    }
  }
  return out;
}

function chunk(tag: string, bytes: Uint8Array) {
  const out = new Uint8Array(12 + bytes.length),
    v = new DataView(out.buffer);
  v.setUint32(0, bytes.length);
  out.set(new TextEncoder().encode(tag), 4);
  out.set(bytes, 8);
  let crc = 0xffffffff;
  for (let i = 4; i < out.length - 4; i++) {
    crc ^= out[i];
    for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  v.setUint32(out.length - 4, ~crc);
  return out;
}
export async function hdrPng(frames: PhotoFrame[], spacing: number, deghost = false) {
  const { width, height } = frames[0];
  const header = new Uint8Array(13),
    view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([16, 2], 8);
  const rows = merge(frames, spacing, true, deghost);
  const stream = new Blob([rows.buffer]).stream().pipeThrough(new CompressionStream("deflate"));
  const image = new Uint8Array(await new Response(stream).arrayBuffer());
  return new Blob(
    [
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", header),
      chunk("cICP", new Uint8Array([9, 16, 0, 1])),
      chunk("IDAT", image),
      chunk("IEND", new Uint8Array()),
    ],
    { type: "image/png" },
  );
}
