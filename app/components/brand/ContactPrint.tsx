"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { IconPlayerPlay, IconRotateClockwise2 } from "@tabler/icons-react";
import shape from "./edgeprint.json";

const photo = "/landing/frame-original.jpg";
const steps = [0, 1, 2, 3, 4];
const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Five strips of the same negative receive successively longer exposures. */
export function ContactPrint() {
  const id = "print-" + useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const bench = useRef<HTMLDivElement>(null);
  const raf = useRef(0);
  const interacted = useRef(false);
  const [value, setValue] = useState(100);
  const [running, setRunning] = useState(false);

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    setRunning(false);
  }, []);
  const expose = useCallback(() => {
    stop();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(100);
      return;
    }
    setRunning(true);
    const start = performance.now();
    function step(time: number) {
      const progress = clamp((time - start) / 2750);
      setValue(Math.round(progress * 100));
      if (progress < 1) raf.current = requestAnimationFrame(step);
      else stop();
    }
    raf.current = requestAnimationFrame(step);
  }, [stop]);
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      // Focusing the slider can scroll it into view after the first keypress.
      // The reduced-motion print already starts fully exposed.
      if (!interacted.current && !preference.matches) expose();
    }, { threshold: .3 });
    observer.observe(bench.current!);
    const settle = () => { if (preference.matches && raf.current) { stop(); setValue(100); } };
    preference.addEventListener("change", settle);
    return () => { observer.disconnect(); cancelAnimationFrame(raf.current); preference.removeEventListener("change", settle); };
  }, [expose, stop]);

  return (
    <div className="sg-bench" ref={bench}>
      <div className="sg-bench-copy">
        <h2>One last<br /><em>exposure.</em></h2>
        <p>The SG plate is your negative. Give the paper more light and watch the Firebird appear, one strip at a time.</p>
        <div className="sg-exposure-control">
          <label htmlFor={id + "-slider"}>Print exposure</label>
          <output htmlFor={id + "-slider"}>{value}%</output>
          <input id={id + "-slider"} type="range" min="0" max="100" value={value}
            aria-valuetext={value + " percent exposure"} onChange={event => {
              interacted.current = true;
              stop();
              setValue(Number(event.currentTarget.value));
            }} />
          <button type="button" onClick={() => {
            interacted.current = true;
            if (running) stop();
            else expose();
          }}>
            {running ? <span aria-hidden>Ⅱ</span> : value === 100 ? <IconRotateClockwise2 size={15} aria-hidden /> : <IconPlayerPlay size={15} aria-hidden />}
            {running ? "Hold exposure" : value === 100 ? "Expose again" : "Expose the print"}
          </button>
        </div>
      </div>
      <figure className="sg-easel" aria-label="A five-step contact print of the Firebird through Silvergrain’s SG negative">
        <div className="sg-print-paper">
          <div className="sg-print-edge"><span>Silvergrain</span><span>Contact print</span></div>
          <svg className="sg-proof-art" viewBox="0 0 144 86" role="img" aria-label="The photograph develops in five bands inside the SG mark.">
            <defs>
              <path id={id + "-stamp"} d={shape.mark} fillRule="evenodd" />
              <clipPath id={id + "-cut"}><path d={shape.mark} clipRule="evenodd" /></clipPath>
              <image id={id + "-photo"} href={photo} x="4" y="6" width="93" height="88" preserveAspectRatio="xMidYMid slice" />
              {steps.map(i => <clipPath key={i} id={id + "-step" + i}><rect x={6 + 17.6 * i} y="12" width="17.62" height="78" /></clipPath>)}
            </defs>
            <g transform="translate(-2 -10)">
              <use href={"#" + id + "-stamp"} fill="#d8cdba" />
              <g clipPath={`url(#${id}-cut)`}>
                {steps.map(i => {
                  const amount = clamp((value * 1.65 - (4 - i) * 13) / 100);
                  return <g key={i} clipPath={`url(#${id}-step${i})`} opacity={amount}>
                    <use href={"#" + id + "-photo"} className="sg-printed-photo" />
                    <rect width="100" height="100" fill="#191511" opacity={.17 + .08 * i} />
                  </g>;
                })}
              </g>
              <use href={"#" + id + "-stamp"} fill="none" stroke="#3d3129" strokeWidth=".15" opacity=".65" />
            </g>
            {steps.map(i => <g key={i} transform={`translate(${4 + i * 17.6} 79)`}>
              <rect width="17" height="1.1" fill="#2a211b" opacity={.2 + i * .17} />
              <text x="8.5" y="5" textAnchor="middle" fill="#63584e" fontSize="2.7" fontFamily="monospace">0{i + 1}</text>
            </g>)}
            <g transform="translate(105 4)">
              <rect width="34" height="74" fill="#221d19" />
              <image href={photo} x="4" y="4" width="26" height="31" preserveAspectRatio="xMidYMid slice" className="sg-negative-thumb" />
              <image href={photo} x="4" y="39" width="26" height="31" preserveAspectRatio="xMidYMid slice" className="sg-positive-thumb" />
              {Array.from({length: 12}, (_, i) => <path key={i} d={`M1 ${3 + 6*i}h1.6v2.3H1z M31.4 ${3 + 6*i}H33v2.3h-1.6z`} fill="#b6aa97" />)}
            </g>
          </svg>
        </div>
      </figure>
    </div>
  );
}
