import shape from "./edgeprint.json";
import { useId, type CSSProperties } from "react";

const bands = [[0, 39], [39, 21], [60, 40]] as const;

export function SilvergrainMark({ size = 24, title }: { size?: number; title?: string }) {
  const id = "sg-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const micro = size <= 20;
  return (
    <svg className="sg-stamp" width={size} height={size} viewBox={micro ? "0 0 16 16" : "0 0 100 100"} fill="currentColor" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false">
      {micro ? <path fillRule="evenodd" d={shape.smallMark} /> : <>
        <defs>
          <path id={id} fillRule="evenodd" d={shape.mark} />
          {bands.map(([y, height]) => <clipPath key={y} id={`${id}-${y}`}><rect y={y} width={100} height={height} /></clipPath>)}
        </defs>
        {bands.map(([y], i) => (
          <g key={y} clipPath={`url(#${id}-${y})`}>
            <use href={`#${id}`} className="sg-stamp-pass"
              style={{ "--shift": (i === 1 ? 17 : -12) + "px", "--delay": (65 * i) + "ms" } as CSSProperties} />
          </g>
        ))}
      </>}
    </svg>
  );
}

/** The drawn outlines also supply the grain animation and the social card. */
export function SilvergrainWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`brand-wordmark ${className}`.trim()}>
      <span className="sr-only">Silvergrain</span>
      <svg viewBox={`0 0 ${shape.width} ${shape.height}`} aria-hidden="true" focusable="false">
        {shape.letters.map((letter, i) => <path key={letter.x} style={{ "--glyph": i } as CSSProperties} fill="currentColor" fillRule="evenodd" d={letter.path} />)}
      </svg>
    </span>
  );
}

export function SilvergrainLockup({ size = 30 }: { size?: number }) {
  return <span className="brand-lockup"><SilvergrainMark size={size} /><SilvergrainWordmark /></span>;
}
