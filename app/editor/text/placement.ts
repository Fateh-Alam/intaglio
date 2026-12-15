import { layoutLayer, type Measure } from "./titleEngine";
import type { TitleLayer } from "./titleModel";
import { hasInk } from "./stickers";

/** Keep each stamp's intended position if possible. Otherwise seek a free
 * part of the frame before allowing a partial overlap. Never move old ink. */
export function placeStamp(layer: TitleLayer, others: TitleLayer[], aspect: number, measure: Measure) {
  const bounds = (l: TitleLayer) => layoutLayer(l, 1000, 1000 / aspect, measure).bounds;
  const taken = others.filter(hasInk).map(bounds);
  const b = bounds(layer);
  const dx = Math.min(0.5, (b.x1 - b.x0) / 2 + 0.045),
    dy = Math.min(0.5, (b.y1 - b.y0) / 2 + 0.045);
  const positions = [
    [layer.x, layer.y],
    [0.22, 0.78],
    [0.76, 0.81],
    [0.22, 0.21],
    [0.74, 0.22],
    [0.5, 0.5],
    [0.5, 0.82],
    [0.5, 0.18],
    [0.22, 0.5],
    [0.78, 0.5],
  ];
  let best = layer,
    overlap = Infinity;
  for (const [u, v] of positions) {
    const x = Math.max(dx, Math.min(1 - dx, u)),
      y = Math.max(dy, Math.min(1 - dy, v));
    const hits = taken.reduce(
      (sum, box) =>
        sum +
        Math.max(0, Math.min(x + dx, box.x1) - Math.max(x - dx, box.x0)) *
          Math.max(0, Math.min(y + dy, box.y1) - Math.max(y - dy, box.y0)),
      0,
    );
    if (hits < overlap) {
      overlap = hits;
      best = { ...layer, x, y };
    }
    if (!hits) break;
  }
  return best;
}
