/**
 * The Silvergrain mark: a disc of silver-halide crystals whose density falls
 * from lower left to upper right, a photograph made of grain. Positions come
 * from a fixed seed so the mark is identical on every render and platform.
 */

import { markGrains } from "./markGrains";

const DETAILED = markGrains(520);
const SIMPLE = markGrains(34, 11);

export function SilvergrainMark({ size = 22, title }: { size?: number; title?: string }) {
  const grains = size <= 24 ? SIMPLE : DETAILED;
  return (
    <svg width={size} height={size} viewBox="-1 -1 2 2" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <circle r="0.985" fill="none" stroke="currentColor" strokeOpacity="0.32" strokeWidth={size <= 24 ? 0.07 : 0.03} />
      {grains.map((grain, index) => (
        <circle key={index} cx={grain.x.toFixed(4)} cy={grain.y.toFixed(4)} r={grain.r.toFixed(4)} fill="currentColor" />
      ))}
    </svg>
  );
}

/** Wordmark set in the brand serif. */
export function SilvergrainWordmark({ className = "" }: { className?: string }) {
  return <span className={`brand-wordmark ${className}`}>Silvergrain</span>;
}
