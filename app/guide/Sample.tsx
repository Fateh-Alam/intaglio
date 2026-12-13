"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { IconArrowsHorizontal, IconMaximize, IconMinimize } from "@tabler/icons-react";
import { TileRenderer } from "../components/landing/TileRenderer";
import { EFFECT_BY_ID } from "../editor/effects/catalog";
import { DITHER_METHODS, DITHER_PALETTES, type CreativeEffect } from "../editor/effects/settings";
import { controls, treatment } from "./samples";

type Engine = RefObject<TileRenderer | null>;

// Keep one context across the reader. Changing lessons resets the controls and
// cancels any pending image without disturbing the photograph in the editor.
export default function Sample({ id }: { id: string }) {
  const renderer = useRef<TileRenderer | null>(null);
  useEffect(() => () => {
    renderer.current?.dispose();
    renderer.current = null;
  }, []);
  return <Example key={id} id={id} renderer={renderer} />;
}

function Example({ id, renderer }: { id: string; renderer: Engine }) {
  const [example] = useState(() => treatment(id));
  const [settings, setSettings] = useState(example?.[1]);
  const [image, setImage] = useState<string | null>();
  const split = id === "first-edit" ? 62 : 45;
  const [position, setPosition] = useState(split);
  const [large, setLarge] = useState(false);
  const [layer, setLayer] = useState(0);

  useEffect(() => {
    if (!settings) return;
    let active = true;
    const timer = setTimeout(() => {
      const engine = renderer.current ??= new TileRenderer(512, 640);
      void engine.render(settings).then(url => {
        if (active) setImage(url);
      });
    }, 50);
    return () => { active = false; clearTimeout(timer); };
  }, [settings, renderer]);

  if (!example || !settings) return null;
  const layers = settings.creativeEffects;
  const stack = layers && layers.length > 1;
  return <figure className="sg-lesson-sample" data-enlarged={large || undefined}>
    <div className="sg-lesson-proof"><span>Firebird</span>
      <button type="button" aria-expanded={large} aria-label={large ? "Restore sample size" : "Enlarge sample"} onClick={event => {
        const article = event.currentTarget.closest("article");
        setLarge(!large);
        article?.scrollTo(0, 0);
      }}>{large ? <IconMinimize size={15}/> : <IconMaximize size={15}/>}</button>
    </div>
    <div className="sg-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="Original sample photograph" src="/demo.jpg" />
      {image && <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img alt={example[0] + " on the sample photograph"} src={image} style={{ clipPath: "inset(0 0 0 " + position + "%)" }} />
        {position > 31 && <b aria-hidden>Before</b>}
        {position < 72 && <b aria-hidden className="sg-after">After</b>}
        <span aria-hidden style={{ left: position + "%" }}><IconArrowsHorizontal size={18} /></span>
        <input type="range" aria-label="Compare original and edit" aria-valuetext={position + "% original"} min="0" max="100" value={position} onChange={event => setPosition(Number(event.target.value))} />
      </>}
    </div>
    <figcaption>
      {image !== null && <strong>{example[0]}</strong>}
      {image === null ? "Original only. Live comparison is unavailable on this device." : image ? "Drag to compare. Original on the left." : "Preparing the sample…"}
    </figcaption>
    {image && <fieldset className="sg-tune">
      <legend>Sample settings</legend>
      {stack && <select aria-label="Sample layer" value={layer} onChange={e => setLayer(Number(e.target.value))}>
        {layers.map((l, i) => <option value={i} key={l.id}>{i + 1} · {EFFECT_BY_ID.get(l.effect)?.name}</option>)}
      </select>}
      {controls(id, settings, layer).map(knob => (
        <label key={knob.label}>
          {knob.label}
          {knob.directions ? <select value={knob.value} onChange={e => setSettings(knob.change(Number(e.target.value)))}>
            <option value={0}>Left to right</option><option value={180}>Right to left</option>
            <option value={90}>Top to bottom</option><option value={-90}>Bottom to top</option>
          </select> : <>
            <output aria-hidden>{knob.format(knob.value)}</output>
            <input type="range" aria-label={knob.label} aria-valuetext={knob.format(knob.value)}
              min={knob.min} max={knob.max} step={knob.step} value={knob.value}
              onChange={e => setSettings(knob.change(e.target.valueAsNumber))} />
          </>}
        </label>
      ))}
      {layers && layers[layer] && <LayerOptions layer={layers[layer]} key={layer}
        change={patch => setSettings({ ...settings, creativeEffects: layers.map((l, i) => i === layer ? { ...l, ...patch } : l) })} />}
      <button type="button" onClick={() => { setPosition(split); setSettings(example[1]); setLayer(0); }}>Reset sample</button>
    </fieldset>}
  </figure>;
}

function LayerOptions({ layer, change }: { layer: CreativeEffect; change: (patch: Partial<CreativeEffect>) => void }) {
  const def = EFFECT_BY_ID.get(layer.effect)!;
  if (!def.palette && !def.colors && !def.glyphs) return null;
  const caption = layer.effect === "studio-frame" || layer.effect === "stamp-ink";
  const swatches = def.colorSlots ?? { shadow: "Color 1", light: "Color 2" };
  return <details className="sg-options">
    <summary>{def.palette ? "Dither method & palette" : def.glyphs ? "Lettering & color" : "Change colors"}</summary>
    {def.glyphs && <label>{caption ? "Caption" : "Character ramp"}
      <input type="text" maxLength={64} value={layer.glyphs} onChange={e => change({ glyphs: e.target.value })} />
    </label>}
    {def.colors && (["shadow", "light"] as const).map(key => swatches[key] && <label key={key}>{swatches[key]}
      <input type="color" value={layer[key]} onChange={e => change({ [key]: e.target.value })} />
    </label>)}
    {def.palette && <>
      <label>Dither method
        <select value={layer.dither} onChange={e => change({ dither: e.target.value as CreativeEffect["dither"] })}>
          {Object.entries(DITHER_METHODS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
        </select>
      </label>
      <label>Palette
        <select value={layer.palette} onChange={e => change({ palette: e.target.value as CreativeEffect["palette"] })}>
          {Object.entries(DITHER_PALETTES).map(([id, item]) => <option value={id} key={id}>{item.name}</option>)}
        </select>
      </label>
      {layer.palette === "custom" && layer.customPalette.map((color, i) =>
        <label key={i}>Custom color {i + 1}
          <input type="color" value={color} onChange={e => change({ customPalette: layer.customPalette.map((c, n) => n === i ? e.target.value : c) })} />
        </label>)}
    </>}
    {(def.palette || (def.glyphs && !caption)) && <label>Invert tone mapping
      <input type="checkbox" checked={layer.invert} onChange={e => change({ invert: e.target.checked })} />
    </label>}
  </details>;
}
