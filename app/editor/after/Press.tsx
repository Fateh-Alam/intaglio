"use client";

import { useRef, useState } from "react";
import { IconArrowRight, IconArrowRotaryRight, IconDownload, IconShare } from "@tabler/icons-react";
import { Box, type BoxHandle, type Design } from "./Box";
import { covers, editionFilename, papers, preparePrint } from "./edition";
import { saveArtwork } from "./saveArtwork";
import { AfterHeading } from "./AfterHeading";
import "./editions.css";

type PressProps = {
  design: Design;
  image: HTMLImageElement;
  look: string;
  onDesign: (design: Design) => void;
  painted: boolean;
  onPublish: () => void;
  onSave: () => void;
  onZine: () => void;
};

export function Press({ design, image, look, painted, onDesign, onPublish, onSave, onZine }: PressProps) {
  const box = useRef<BoxHandle>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { title, paper, variant } = design;

  async function downloadCover() {
    setSaving(true);
    setError("");
    try {
      await preparePrint([image], title);
      if (box.current) await saveArtwork(box.current.art(), `${editionFilename(title)}-Recipe-artwork`);
    } catch {
      setError("Couldn’t save the artwork. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="ah-edition" aria-label="Recipe Press">
    <div className="ah-worktop">
      <Box ref={box} image={image} look={look} design={design} />
      <p className="ah-object-hint">Drag to turn · Tap for the next side</p>
    </div>
    <div className="ah-edition-panel">
      <div>
        <AfterHeading name="Recipe Press" />
        <p>{painted?"Your strokes appear on the artwork and zine. The recipe carries the underlying grade.":"Turn the box, name your edition and pick the ink. Save the cover as a PNG or the look as a .slvr."}</p>
      </div>
      <label>
        Edition title
        <input maxLength={24} type="text" autoComplete="off" placeholder="Untitled" spellCheck={false}
          value={title} onChange={event => onDesign({ ...design, title: event.target.value })} />
      </label>
      <div>
        <div className="ah-stock">Paper &amp; ink <span>{papers[paper]?.name}</span></div>
        <div className="ah-papers" role="group" aria-label="Paper and ink">
          {papers.map((stock, index) => (
            <button type="button" key={stock.name} title={stock.name} aria-label={stock.name}
              style={{ backgroundColor: stock.paper }} aria-pressed={paper === index}
              onClick={() => onDesign({ ...design, paper: index })}>
              <i style={{ backgroundColor: stock.ink }} />
              <i style={{ backgroundColor: stock.accent }} />
            </button>
          ))}
        </div>
      </div>
      <div className="ah-switch" role="group" aria-label="Cover artwork">
        {covers.map((label, index) =>
          <button type="button" key={label} aria-pressed={variant === index}
            onClick={() => onDesign({ ...design, variant: index })}>{label}</button>)}
      </div>
      <div className="ah-edition-actions">
        {error && <p role="alert">{error}</p>}
        <div className="ah-pair">
          <button type="button" aria-label="Turn the box" title="Turn the box" onClick={() => box.current?.turn()}>
            <IconArrowRotaryRight size={18} />
          </button>
          <button type="button" disabled={saving} onClick={downloadCover}>
            <IconDownload size={16} /> {saving ? "Saving artwork…" : "Save artwork"}
          </button>
        </div>
        <div className="ah-pair ah-equal">
          <button type="button" onClick={onSave}>Save recipe</button>
          <button type="button" className="ah-ink" onClick={onPublish}>
            <IconShare size={16} /> Publish
          </button>
        </div>
        <button type="button" className="ah-to-next" onClick={onZine}>Pocket Zine <IconArrowRight size={15} /></button>
      </div>
    </div>
  </section>;
}
