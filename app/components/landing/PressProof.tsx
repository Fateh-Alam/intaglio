"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { papers, covers } from "../../editor/after/edition";
import { useAppLinks } from "../../lib/useAppLinks";

const Box = dynamic(() => import("../../editor/after/Box").then(module => module.Box), { ssr: false });

/** A local proof, made with the same six printed faces as the editor. */
export function PressProof() {
  const plate = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<HTMLImageElement>();
  const [failed, setFailed] = useState(false);
  const [paper, setPaper] = useState(0);
  const [variant, setVariant] = useState(1);
  const links = useAppLinks();

  useEffect(() => {
    const negative = new Image();
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      negative.onload = () => setImage(negative);
      negative.onerror = () => setFailed(true);
      negative.src = "/demo.jpg";
    }, { rootMargin: "420px" });
    observer.observe(plate.current!);
    return () => {
      observer.disconnect();
      negative.onload = negative.onerror = null;
    };
  }, []);

  return <section className="sg-print-section sg-press-proof" id="press" aria-labelledby="sg-press-title">
    <div className="sg-press-plate" ref={plate} style={{ "--paper": papers[paper].paper } as CSSProperties}>
      <div className="sg-press-mount">
        {image && <Box compact image={image} look="Original" design={{ title: "Firebird", paper, variant }} />}
        {failed && <p role="status">Firebird could not load. Try Recipe Press in the editor.</p>}
      </div>
      <div className="sg-press-imprint" aria-hidden="true">
        <span>SG / 0{variant + 1}</span><span>{papers[paper].name}</span>
        <span className="sg-press-register" />
      </div>
    </div>
    <div>
      <p className="sg-kicker">Recipe Press</p>
      <h2 className="sg-title" id="sg-press-title">Box up a look.</h2>
      <p className="sg-lede">Pick a paper and a cover for Firebird. Drag the box to turn it, or focus it and use the arrow keys.</p>
      <div className="sg-press-papers" role="group" aria-label="Paper">
        {papers.map((swatch, i) => <button key={swatch.name} type="button" title={swatch.name}
          aria-label={swatch.name} aria-pressed={paper === i} onClick={() => setPaper(i)}
          style={{ backgroundColor: swatch.paper, color: swatch.ink }}>{paper === i && <span aria-hidden>✓</span>}</button>)}
      </div>
      <div className="sg-filter" role="group" aria-label="Cover">
        {covers.map((label, i) => <button type="button" key={label} aria-pressed={variant === i}
          onClick={() => setVariant(i)}>{label}</button>)}
      </div>
      <p className="sg-lede">In the editor, pack your colour grade into a .slvr recipe. Publish an edition on the Recipe Shelf so someone else can remix it on their own photograph.</p>
      <div className="sg-film-cta">
        <a className="sg-button sg-button-primary" href="/recipes">Browse the Shelf <span aria-hidden>↗</span></a>
        <a className="sg-button" href={links.editor + (links.editor.includes("?") ? "&" : "?") + "sample=1&press=1"}>Open Recipe Press</a>
      </div>
    </div>
  </section>;
}
