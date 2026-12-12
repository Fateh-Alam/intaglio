"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TileRenderer } from "./TileRenderer";
import type { EditorSettings } from "../../types/editor";
import { EFFECTS, EFFECT_GROUPS } from "../../editor/effects/catalog";
import { createEffect } from "../../editor/effects/settings";
import { STOCKS } from "../../editor/onboarding/chapters";

const THUMB_W = 176;
const THUMB_H = 220;

interface Tile { id: string; name: string; group: string; settings: Partial<EditorSettings> }

const STOCK_TILES: Tile[] = STOCKS.map((stock) => ({ id: `stock-${stock.id}`, name: stock.name, group: stock.category, settings: { filmEmulation: stock.id, filmEmulationStrength: 1, grain: 0.08 } }));
const EFFECT_TILES: Tile[] = EFFECTS.map((effect) => ({ id: `fx-${effect.id}`, name: effect.name, group: effect.group, settings: { creativeEffects: [createEffect(effect.id, `tile-${effect.id}`)] } }));

function TileImage({ tile, renderer, onRendered }: { tile: Tile; renderer: () => TileRenderer; onRendered: (id: string) => void }) {
  const holder = useRef<HTMLLIElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const element = holder.current;
    if (!element) return;
    let cancelled = false;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      void renderer().render(tile.settings).then((result) => {
        if (cancelled || !result) return;
        setUrl(result);
        onRendered(tile.id);
      });
    }, { rootMargin: "300px" });
    observer.observe(element);
    return () => { cancelled = true; observer.disconnect(); };
  }, [renderer, tile, onRendered]);
  return (
    <li ref={holder} className="sg-tile" data-ready={url ? "" : undefined}>
      {/* Preview images are local WebGL data URLs. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <span className="sg-tile-frame">{url && <img src={url} alt="" width={THUMB_W} height={THUMB_H} />}</span>
      <span className="sg-tile-name">{tile.name}</span>
      <span className="sg-tile-group">{tile.group}</span>
    </li>
  );
}

/** Every film stock and creative effect, rendered on the visitor's own graphics card. */
export function LiveLibrary() {
  const instance = useRef<TileRenderer | null>(null);
  const renderer = useCallback(() => (instance.current ??= new TileRenderer()), []);
  const [rendered, setRendered] = useState(0);
  const [group, setGroup] = useState<string>("All");
  const total = STOCK_TILES.length + EFFECT_TILES.length;
  const counted = useRef(new Set<string>());
  useEffect(() => () => { instance.current?.dispose(); instance.current = null; }, []);
  const effects = useMemo(() => (group === "All" ? EFFECT_TILES : EFFECT_TILES.filter((tile) => tile.group === group)), [group]);
  const tally = useCallback((id: string) => {
    if (counted.current.has(id)) return;
    counted.current.add(id);
    setRendered(counted.current.size);
  }, []);

  return (
    <div className="sg-library">
      <p className="sg-library-counter" aria-live="polite">
        <i aria-hidden />Rendered on your device just now: <strong>{rendered}</strong> of {total}
      </p>

      <div className="sg-library-block" id="film-stocks">
        <h3>{STOCK_TILES.length} film stocks</h3>
        <p>Colour negative, slide, cinema and black-and-white, each with its own colour response, density curve and grain.</p>
        <ul className="sg-tiles sg-tiles-stocks">
          {STOCK_TILES.map((tile) => <TileImage key={tile.id} tile={tile} renderer={renderer} onRendered={tally} />)}
        </ul>
      </div>

      <div className="sg-library-block" id="effects">
        <h3>{EFFECTS.length} creative effects</h3>
        <p>Stack them, tune them, mask them to part of the frame, give them your own palette, animate them and export a loop.</p>
        <div className="sg-filter" role="group" aria-label="Effect families">
          {["All", ...EFFECT_GROUPS].map((name) => (
            <button type="button" key={name} aria-pressed={group === name} onClick={() => setGroup(name)}>
              {name}<span>{name === "All" ? EFFECTS.length : EFFECTS.filter((effect) => effect.group === name).length}</span>
            </button>
          ))}
        </div>
        <ul className="sg-tiles">
          {effects.map((tile) => <TileImage key={tile.id} tile={tile} renderer={renderer} onRendered={tally} />)}
        </ul>
      </div>
    </div>
  );
}
