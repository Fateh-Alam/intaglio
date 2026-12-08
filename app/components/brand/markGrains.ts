/**
 * Grain positions for the Silvergrain mark, shared by the React component and
 * scripts/brand-assets.ts. A fixed seed keeps every render identical.
 */

export interface Grain { x: number; y: number; r: number }

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Grains inside a unit disc (radius 1, centred at 0,0). Density and size fall
 * from a dense shadow at lower left to a sparse highlight at upper right, so
 * the disc reads as one tone rendered in silver grain.
 */
export function markGrains(count: number, seed = 7): Grain[] {
  const random = seeded(seed);
  const grains: Grain[] = [];
  const base = 1.25 / Math.sqrt(count);
  let attempts = 0;
  while (grains.length < count && attempts < count * 600) {
    attempts++;
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random()) * 0.95;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    // 0 = deep shadow (dense), 1 = highlight (sparse).
    const tone = Math.min(1, Math.max(0, 0.5 + (x - y) * 0.5));
    if (random() < Math.pow(tone, 1.15) * 0.93) continue;
    const size = base * (1.15 - tone * 0.7) * (0.7 + random() * 0.6);
    if (grains.some((g) => Math.hypot(g.x - x, g.y - y) < (g.r + size) * 1.12)) continue;
    grains.push({ x, y, r: size });
  }
  return grains;
}
