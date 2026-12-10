import shape from "./edgeprint.json";

export function SilvergrainMark({ size = 24, title }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox={size <= 20 ? "0 0 16 16" : "0 0 100 100"} fill="currentColor" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false">
      <path fillRule="evenodd" d={size <= 20 ? shape.smallMark : shape.mark} />
    </svg>
  );
}

/** The drawn outlines also supply the grain animation and the social card. */
export function SilvergrainWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`brand-wordmark ${className}`.trim()}>
      <span className="sr-only">Silvergrain</span>
      <svg viewBox={`0 0 ${shape.width} ${shape.height}`} aria-hidden="true" focusable="false">
        {shape.letters.map(letter => <path key={letter.x} fill="currentColor" fillRule="evenodd" d={letter.path} />)}
      </svg>
    </span>
  );
}

export function SilvergrainLockup({ size = 30 }: { size?: number }) {
  return <span className="brand-lockup"><SilvergrainMark size={size} /><SilvergrainWordmark /></span>;
}
