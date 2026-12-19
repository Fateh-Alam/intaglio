"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TileRenderer } from "./TileRenderer";
import { EFFECTS, EFFECT_GROUPS } from "../../editor/effects/catalog";
import { EFFECT_TILES, STOCK_TILES, filterProofs, type Proof } from "./proofs";
import { PrintProof } from "./PrintProof";

const FIRST_SHEET = 18;
const THUMB_W = 176;
const THUMB_H = 220;

function TileImage({ tile, renderer, onRendered, inspect }: {
  tile: Proof;
  renderer: () => TileRenderer;
  onRendered: (id: string) => void;
  inspect: () => void;
}) {
  const holder = useRef<HTMLLIElement>(null);
  const [url, setUrl] = useState<string | null>();
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let cancelled = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void renderer().render(tile.settings).then((result) => {
        if (cancelled) return;
        setUrl(result);
        if (result) onRendered(tile.id);
      });
    }, { rootMargin: "300px" });
    observer.observe(element);
    return () => { cancelled = true; observer.disconnect(); };
  }, [renderer, tile, onRendered]);
  return (
    <li ref={holder} className="sg-tile" data-ready={url ? "" : undefined}>
      <button type="button" aria-haspopup="dialog" aria-label={"Compare " + tile.name + " with original"} onClick={inspect}>
        <span className="sg-tile-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt="" width={THUMB_W} height={THUMB_H} />}
          {url === null && <small>Preview unavailable</small>}
        </span>
        <span className="sg-tile-name">{tile.name}</span>
        <span className="sg-tile-group">{tile.group}</span>
      </button>
    </li>
  );
}

/** Every film stock and creative effect, rendered on the visitor's own graphics card. */
export function LiveLibrary() {
  const instance = useRef<TileRenderer | null>(null);
  const renderer = useCallback(() => (instance.current ??= new TileRenderer()), []);
  const [rendered, setRendered] = useState(0);
  const [group, setGroup] = useState<string>("All");
  const [selection, setSelection] = useState<{ tile: Proof; list: Proof[] }>();
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const sheet = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (expanded) sheet.current?.children[FIRST_SHEET]?.querySelector("button")?.focus({ preventScroll: true });
  }, [expanded]);
  const total = STOCK_TILES.length + EFFECT_TILES.length;
  const counted = useRef(new Set<string>());
  useEffect(() => () => { instance.current?.dispose(); instance.current = null; }, []);
  const effects = useMemo(() => filterProofs(group, query), [group, query]);
  const tally = useCallback((id: string) => {
    if (counted.current.has(id)) return;
    counted.current.add(id);
    setRendered(counted.current.size);
  }, []);

  return (
    <div className="sg-print-library">
      <p className="sg-library-counter">
        <i aria-hidden />Previewed here <strong>{rendered}</strong> of {total}
      </p>

      <div className="sg-library-block" id="film-stocks">
        <h3>{STOCK_TILES.length} film stocks</h3>
        <p>Colour negative, slide, cinema and black-and-white, each with its own colour response, density curve and grain.</p>
        <ul className="sg-tiles sg-tiles-stocks">
          {STOCK_TILES.map((tile) => <TileImage key={tile.id} tile={tile} renderer={renderer} onRendered={tally} inspect={() => setSelection({ tile, list: STOCK_TILES })} />)}
        </ul>
      </div>

      <div className="sg-library-block" id="effects">
        <h3>{EFFECTS.length} creative effects</h3>
        <p>Stack them, tune them, mask them to part of the frame, give them your own palette, animate them and export a loop.</p>
        <input type="search" className="sg-proof-search" aria-label="Search effects" placeholder="Search effects by name or family"
          value={query} onChange={event => { setQuery(event.target.value); setExpanded(false); }} />
        <div className="sg-filter" role="group" aria-label="Effect families">
          {["All", ...EFFECT_GROUPS].map((name) => (
            <button type="button" key={name} aria-pressed={group === name} onClick={() => { setGroup(name); setExpanded(false); }}>
              {name}<span>{name === "All" ? EFFECTS.length : EFFECTS.filter((effect) => effect.group === name).length}</span>
            </button>
          ))}
        </div>
        <p className="sg-proof-count" role="status">{effects.length ? effects.length + (effects.length === 1 ? " effect" : " effects") : "No matches. Try another family or clear the search."}</p>
        <ul className="sg-tiles" id="sg-effect-proofs" ref={sheet}>
          {(expanded ? effects : effects.slice(0, FIRST_SHEET)).map((tile) => <TileImage key={tile.id} tile={tile} renderer={renderer} onRendered={tally} inspect={() => setSelection({ tile, list: effects })} />)}
        </ul>
        {!expanded && effects.length > FIRST_SHEET && <button type="button" className="sg-button sg-more-proofs"
          aria-controls="sg-effect-proofs" onClick={() => setExpanded(true)}>Show all {effects.length} effects <span aria-hidden>↓</span></button>}
      </div>
      {selection && <PrintProof selection={selection.tile} list={selection.list} dismiss={() => setSelection(undefined)} />}
    </div>
  );
}
