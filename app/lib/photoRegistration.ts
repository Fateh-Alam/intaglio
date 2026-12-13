// Local, global registration for a bracket or a change in focus distance.
// The inverse map goes from the reference grid to the moving photograph,
// centred at ((width - 1) / 2, (height - 1) / 2). Offsets are in source pixels.
export type Alignment = { dx: number; dy: number; scale: number; confidence: number };
type Pixels = Uint8ClampedArray | Uint16Array;
type Frame<T extends Pixels = Pixels> = { width: number; height: number; data: T };
type Level = { w: number; h: number; block: number; luma: Float32Array };

const uncertain = (): Alignment => ({ dx: 0, dy: 0, scale: 1, confidence: 0 });

function validate(a: Frame, b: Frame) {
  if (
    a.width !== b.width || a.height !== b.height ||
    !Number.isInteger(a.width) || !Number.isInteger(a.height) ||
    a.width < 1 || a.height < 1 ||
    a.data.length !== 4 * a.width * a.height || a.data.length !== b.data.length
  ) throw Error("Align photographs with matching dimensions.");
}

// Bound working memory independently of camera resolution. Each sample is
// the mean of a square block. Ignore incomplete blocks at the far edges.
function pyramid({ width, height, data }: Frame) {
  let block = 1;
  while (Math.max(width, height) / block > 1024) block *= 2;
  let w = Math.floor(width / block), h = Math.floor(height / block);
  const limit = data instanceof Uint16Array ? 65535 : 255;
  const luma = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let total = 0, count = 0;
      for (let j = 0; j < block; j++) {
        let i = 4 * ((y * block + j) * width + x * block);
        for (let k = 0; k < block; k++, i += 4)
          if (data[i + 3]) {
            total += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
            count++;
          }
      }
      luma[y * w + x] = count ? total / (limit * count) : NaN;
    }
  const levels: Level[] = [{ w, h, block, luma }];
  while (Math.max(w, h) > 112 && Math.min(w, h) >= 40) {
    const previous = levels.at(-1)!;
    w = Math.floor(w / 2);
    h = Math.floor(h / 2);
    block *= 2;
    const next = new Float32Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * previous.w + x) * 2, p = previous.luma;
        next[y * w + x] = (p[i] + p[i + 1] + p[i + previous.w] + p[i + previous.w + 1]) * 0.25;
      }
    levels.push({ w, h, block, luma: next });
  }
  return levels.reverse();
}

// Gradient direction survives changes in exposure. Softly limit the weight
// of high-contrast edges, so a clipped window cannot dominate the match.
function gradients({ w, h, luma: p }: Level) {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  let xx = 0, xy = 0, yy = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x, dx = p[i + 1] - p[i - 1], dy = p[i + w] - p[i - w];
      if (!Number.isFinite(dx + dy + p[i])) continue;
      const norm = 1 / Math.sqrt(0.01 + dx * dx + dy * dy);
      gx[i] = dx * norm;
      gy[i] = dy * norm;
      xx += gx[i] * gx[i];
      yy += gy[i] * gy[i];
      xy += gx[i] * gy[i];
    }
  // A flat sky or a single straight edge cannot constrain both axes.
  if (xx + yy < 0.001 * w * h || xx * yy - xy * xy < 0.001 * (xx + yy) ** 2) return null;
  return { gx, gy };
}

function sample(p: Float32Array, i: number, w: number, fx: number, fy: number) {
  return (p[i] * (1 - fx) + p[i + 1] * fx) * (1 - fy) +
    (p[i + w] * (1 - fx) + p[i + w + 1] * fx) * fy;
}

export function estimateAlignment(reference: Frame, moving: Frame): Alignment {
  validate(reference, moving);
  if (Math.min(reference.width, reference.height) < 16) return uncertain();
  const a = pyramid(reference), b = pyramid(moving);
  let best = uncertain();
  for (let level = 0; level < a.length; level++) {
    const { block, w, h } = a[level];
    const ref = gradients(a[level]), src = gradients(b[level]);
    if (!ref || !src) break;
    const cx = (reference.width / block - 1) / 2, cy = (reference.height / block - 1) / 2;
    const step = Math.max(1, Math.floor(w * h / 24000));
    // Normalized cross-correlation of vector gradients in the common area.
    // Bilinear interpolation allows subpixel translation and breathing.
    const score = (dx: number, dy: number, scale: number) => {
      let dot = 0, first = 0, second = 0;
      for (let y = 1; y < h - 1; y++) {
        const sy = (y - cy) * scale + cy + dy;
        if (sy < 1 || sy > h - 2) continue;
        const iy = Math.floor(sy), fy = sy - iy;
        // Shift the sampling grid per row to avoid locking to a repeated
        // vertical edge and dropping the rest of the scene.
        const phase = ((y * 2654435761) >>> 0) % step;
        for (let x = 1 + phase; x < w - 1; x += step) {
          const sx = (x - cx) * scale + cx + dx;
          if (sx < 1 || sx > w - 2) continue;
          const ix = Math.floor(sx), fx = sx - ix, j = iy * w + ix;
          const rx = ref.gx[y * w + x], ry = ref.gy[y * w + x];
          const mx = sample(src.gx, j, w, fx, fy), my = sample(src.gy, j, w, fx, fy);
          dot += rx * mx + ry * my;
          first += rx * rx + ry * ry;
          second += mx * mx + my * my;
        }
      }
      return first && second ? Math.min(1, dot / Math.sqrt(first * second)) : 0;
    };
    let peak: Alignment = uncertain();
    if (level === 0) {
      // Search up to 8% translation, then reject ambiguous repeated patterns.
      const sx = Math.ceil(w * 0.08), sy = Math.ceil(h * 0.08);
      const candidates: Alignment[] = [];
      for (let dy = -sy; dy <= sy; dy++)
        for (let dx = -sx; dx <= sx; dx++)
          for (let k = -2; k <= 2; k++) {
            const scale = 1 + k * 0.02, confidence = score(dx, dy, scale);
            const match = { dx, dy, scale, confidence };
            candidates.push(match);
            if (confidence > peak.confidence) peak = match;
          }
      if (peak.confidence < 0.3 || candidates.some((other) =>
        other.confidence >= peak.confidence - 0.02 &&
        (Math.abs(peak.dx - other.dx) > 2 || Math.abs(peak.dy - other.dy) > 2)
      )) return uncertain();
    } else {
      const dx = best.dx / block, dy = best.dy / block;
      peak = { dx, dy, scale: best.scale, confidence: score(dx, dy, best.scale) };
    }
    // Refine from the same centre throughout a pass. Small changes in focus
    // distance can affect scale and translation together.
    const passes = level === a.length - 1 ? 5 : 3;
    for (let pass = 0; pass < passes; pass++) {
      const centre = peak, delta = 0.5 ** (pass + 1);
      for (let i = -1; i <= 1; i++)
        for (let j = -1; j <= 1; j++)
          for (let k = -1; k <= 1; k++) {
            if (!i && !j && !k) continue;
            const dx = centre.dx + i * delta, dy = centre.dy + j * delta;
            const scale = centre.scale + k * delta * 0.02 / 2 ** level;
            if (scale < 0.95 || scale > 1.05) continue;
            const confidence = score(dx, dy, scale);
            if (confidence > peak.confidence) peak = { dx, dy, scale, confidence };
          }
    }
    // A heavily defocused frame may lose all shared fine detail. Keep the
    // last reliable coarse result in that case.
    if (peak.confidence < Math.max(0.3, best.confidence * 0.8)) break;
    best = { ...peak, dx: peak.dx * block, dy: peak.dy * block };
  }
  return best;
}

// Straight-alpha input. Interpolate premultiplied colour, keeping the
// original bit depth. Transparent uncovered pixels carry no merge weight.
export function warpFrame<T extends Pixels>(
  reference: Frame,
  moving: Frame<T>,
  { dx, dy, scale, confidence }: Alignment,
): Frame<T> {
  validate(reference, moving);
  if (!Number.isFinite(dx + dy + scale + confidence) || scale <= 0) throw Error("Invalid frame alignment.");
  if (confidence < 0.3 || (!dx && !dy && scale === 1)) return moving;
  const { width: w, height: h, data: src } = moving;
  const out = (src instanceof Uint16Array ? new Uint16Array(src.length) : new Uint8ClampedArray(src.length)) as T;
  const cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    const sy = (y - cy) * scale + cy + dy;
    if (sy < 0 || sy > h - 1) continue;
    const iy = Math.floor(sy), fy = sy - iy;
    for (let x = 0; x < w; x++) {
      const sx = (x - cx) * scale + cx + dx;
      if (sx < 0 || sx > w - 1) continue;
      const ix = Math.floor(sx), fx = sx - ix;
      const a = 4 * (iy * w + ix), b = ix === w - 1 ? a : a + 4;
      const c = iy === h - 1 ? a : a + 4 * w, d = c + b - a;
      const wa = src[a + 3] * (1 - fx) * (1 - fy), wb = src[b + 3] * fx * (1 - fy);
      const wc = src[c + 3] * (1 - fx) * fy, wd = src[d + 3] * fx * fy;
      const alpha = wa + wb + wc + wd, i = 4 * (y * w + x);
      if (!alpha) continue;
      out[i + 3] = Math.round(alpha);
      for (let k = 0; k < 3; k++)
        out[i + k] = Math.round((wa * src[a + k] + wb * src[b + k] + wc * src[c + k] + wd * src[d + k]) / alpha);
    }
  }
  return { width: w, height: h, data: out };
}
