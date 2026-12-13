// Raster components are ordinary editable brushes with a non-destructive
// starting matte. Store the depth field, so changing the range loses no data.
export type Selection = {
  kind: "object" | "depth";
  width: number;
  height: number;
  data: string;
  low: number;
  high: number;
  falloff: number;
  invert: boolean;
  angle: number;
};
export type Seed = { x: number; y: number; remove: boolean };

export function encodeMap(data: Uint8Array) {
  let s = "";
  for (let i = 0; i < data.length; i += 16384) s += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(s);
}

/** Multi-source flood, with a cost for crossing edges and for moving away
 * from the seed colour. Every pixel enters the queue at most once. */
export function connectedObject(
  image: { width: number; height: number; data: Uint8ClampedArray },
  seeds: Seed[],
  tolerance: number,
  snap = 0.55,
  hair = 0,
) {
  const { width: w, height: h, data: d } = image,
    n = w * h;
  const owner = new Int32Array(n),
    q = new Int32Array(n),
    mask = new Uint8Array(n);
  let head = 0,
    tail = 0;
  const limit = Math.max(2, tolerance * 2.55) ** 2,
    edge = limit * Math.max(0.015, 1 - snap);
  const diff = (a: number, b: number) =>
    0.27 * (d[a] - d[b]) ** 2 + 0.55 * (d[a + 1] - d[b + 1]) ** 2 + 0.18 * (d[a + 2] - d[b + 2]) ** 2;
  for (const s of seeds) {
    const i =
      Math.min(h - 1, Math.max(0, Math.floor(s.y * h))) * w + Math.min(w - 1, Math.max(0, Math.floor(s.x * w)));
    if (!d[4 * i + 3]) continue;
    if (!owner[i]) q[tail++] = i;
    owner[i] = (s.remove ? -1 : 1) * (i + 1);
  }
  const visit = (i: number, p: number) => {
    if (
      owner[p] ||
      !d[4 * p + 3] ||
      diff(4 * p, 4 * i) > edge ||
      diff(4 * p, 4 * (Math.abs(owner[i]) - 1)) > limit
    )
      return;
    owner[p] = owner[i];
    q[tail++] = p;
  };
  while (head < tail) {
    const i = q[head++];
    mask[i] = owner[i] > 0 ? 255 : 0;
    if (i % w) visit(i, i - 1);
    if (i % w < w - 1) visit(i, i + 1);
    if (i >= w) visit(i, i - w);
    if (i + w < n) visit(i, i + w);
  }
  if (!hair) return mask;
  // Estimate sub-pixel coverage along the local background-to-hair colour line.
  // Scan a bounded band on each side of the contour and leave seed marks hard.
  const out = mask.slice(),
    r = 1 + Math.round(6 * hair);
  const band = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if ((i % w && mask[i] !== mask[i - 1]) || (i >= w && mask[i] !== mask[i - w])) {
      const x = i % w,
        y = (i / w) | 0;
      for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j++)
        band.fill(1, j * w + Math.max(0, x - r), j * w + Math.min(w, x + r + 1));
    }
  }
  for (let i = 0; i < n; i++) {
    if (!band[i] || Math.abs(owner[i]) === i + 1 || !d[4 * i + 3]) continue;
    let fr = 0,
      fg = 0,
      fb = 0,
      br = 0,
      bg = 0,
      bb = 0,
      f = 0,
      b = 0;
    const x = i % w,
      y = (i / w) | 0;
    for (let j = Math.max(0, y - r); j <= Math.min(h - 1, y + r); j += 2)
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k += 2) {
        const p = j * w + k;
        if (mask[p]) {
          fr += d[p * 4];
          fg += d[p * 4 + 1];
          fb += d[p * 4 + 2];
          f++;
        } else {
          br += d[p * 4];
          bg += d[p * 4 + 1];
          bb += d[p * 4 + 2];
          b++;
        }
      }
    if (!f || !b) continue;
    br /= b;
    bg /= b;
    bb /= b;
    fr = fr / f - br;
    fg = fg / f - bg;
    fb = fb / f - bb;
    const norm = fr * fr + fg * fg + fb * fb;
    if (norm < 120) continue;
    const alpha = ((d[i * 4] - br) * fr + (d[i * 4 + 1] - bg) * fg + (d[i * 4 + 2] - bb) * fb) / norm;
    out[i] = Math.round(mask[i] * (1 - hair) + 255 * hair * Math.max(0, Math.min(1, alpha)));
  }
  return out;
}
export function mapCoverage(
  value: number,
  selection: Pick<Selection, "kind" | "low" | "high" | "falloff" | "invert">,
) {
  const { kind, low, high, falloff, invert } = selection;
  const gap = Math.max(low - value / 255, value / 255 - high, 0);
  const t = Math.min(1, gap / Math.max(0.00001, falloff));
  const amount = kind === "object" ? value / 255 : 1 - t * t * (3 - 2 * t);
  return invert ? 1 - amount : amount;
}

// Keep the same centre-of-pixel rule and bilinear filtering as brush.rs.
export function selectionPixels(selection: Selection, width: number, height: number) {
  const { width: w, height: h, angle } = selection;
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 1536 ||
    h > 1536 ||
    selection.data.length > 3145728
  )
    throw new Error("Invalid selection dimensions.");
  const data = atob(selection.data);
  if (data.length !== w * h) throw new Error("Incomplete selection.");
  const table = Float32Array.from({ length: 256 }, (_, i) => mapCoverage(i, selection));
  const out = new Uint8ClampedArray(width * height * 4);
  const c = Math.cos((angle * Math.PI) / 180),
    s = Math.sin((angle * Math.PI) / 180);
  const at = (x: number, y: number) =>
    table[data.charCodeAt(Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)))];
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const dx = i + 0.5 - width / 2,
        dy = j + 0.5 - height / 2;
      const u = (c * dx + s * dy) / width + 0.5,
        v = (c * dy - s * dx) / height + 0.5;
      if (u < 0 || v < 0 || u > 1 || v > 1) continue;
      const x = u * w - 0.5,
        y = v * h - 0.5,
        l = Math.floor(x),
        t = Math.floor(y),
        a = x - l,
        b = y - t;
      const cov =
        (at(l, t) * (1 - a) + at(l + 1, t) * a) * (1 - b) + (at(l, t + 1) * (1 - a) + at(l + 1, t + 1) * a) * b;
      out[4 * (j * width + i) + 3] = Math.round(255 * cov);
    }
  return out;
}
