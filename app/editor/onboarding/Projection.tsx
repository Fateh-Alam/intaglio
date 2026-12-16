"use client";

import { useState, useRef, useEffect, useMemo, type CSSProperties } from "react";
import { IconArrowRight, IconPlayerPlayFilled, IconSearch, IconX } from "@tabler/icons-react";
import * as THREE from "three";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { markPhotoTexture } from "../render/sourceTexture";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { canSample } from "./Negative";
import { shotSettings } from "./shots";
import { Optics } from "./Optics";
import "./contents.css";
import { PrintStudio } from "./PrintStudio";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { PRESETS } from "../../lib/presets";
import { STUDIO_LOOKS } from "../effects/studioLooks";
import { EFFECTS } from "../effects/catalog";
import type { EditorSettings } from "../../types/editor";
import { reels } from "./program";
import { PLAYBACK_RATE, START } from "./tempo";
import { CurveStudy, PaintMarker } from "./CurveStudy";
import { SelectionFilm } from "./SelectionFilm";
import { Packet, PixelRelief, Paper } from "./Studies";

export const sequence = reels.flatMap(reel => reel.shots.map(shot=>({...shot,reel:reel.title})));
export type Frame=typeof sequence[number];
export const LEAD=10000, BEAT=5000;
export const END=LEAD+BEAT*sequence.length;
export function duration(ms:number) {
  const wall = (ms - START) / (1000 * PLAYBACK_RATE);
  const seconds = ms === END ? Math.round(wall) : Math.floor(wall);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2,"0");
}

const extras:Frame[]=[
  ...FILM_EMULATIONS.filter(s=>s.id!=="none").map(s=>({
    id:"stock:"+s.id, title:s.name, text:s.description, features:[s.category,s.bestFor], reel:"Film stocks"
  })),
  ...PRESETS.map(s=>({id:"preset:"+s.id,title:s.name,text:s.description??"Preset",features:s.tags??[],reel:"Presets"})),
  ...STUDIO_LOOKS.map(s=>({id:"studio:"+s.id,title:s.name,text:s.group,features:s.layers.map(([id])=>EFFECTS.find(e=>e.id===id)?.name??id),reel:"Studio looks"})),
  ...EFFECTS.map(e=>({
    id:"fx:"+e.id, title:e.name, text:e.group, features:e.controls.map(c=>c.label), reel:"Effects"
  })),
];
const opening: Frame = {
  id: "opening", title: "Opening", reel: "First Light",
  text: "A ball of clay breaks into 2,000 grains of Firebird. Follow the photograph from the first stop to the final print.", features: ["Clay title", "Silver", "Amber"],
};
const sections = ["Chapters", "Film stocks", "Effects", "Presets", "Studio looks"];
const chapters = [opening, ...sequence];
const startOf = (shot: Frame) => shot === opening ? START : LEAD + sequence.indexOf(shot) * BEAT;
const groupOf = (shot: Frame) => shot.reel === "Effects" || shot.reel === "Studio looks" ? shot.text : shot.reel;
const swatches = new Map(FILM_EMULATIONS.map(stock => ["stock:" + stock.id, stock.swatch]));

// Only the selected proof needs a render. Give the list precedence over GPU work
// when the pointer is travelling. The playing film's canvas is never touched.
function IndexProof({ shot }: { shot: Frame }) {
  const plate = useRef<HTMLCanvasElement>(null);
  const draw = useRef<((settings: Partial<EditorSettings>) => void) | null>(null);
  const id = shot.id;
  const t = id === "split" ? .5 : id === "opening" ? 1 : .78;
  const settings = useMemo(() => shotSettings(id === "opening" ? "develop" : id, t), [id, t]);

  useEffect(() => {
    const el = plate.current!;
    const source = new Image();
    let renderer: THREE.WebGLRenderer | undefined;
    let graph: IntaglioRenderer | undefined;
    let texture: THREE.Texture | undefined;
    source.src = "/demo.jpg";
    const fallback = () => { el.hidden = true; };
    el.addEventListener("webglcontextlost", fallback);
    draw.current = values => {
      el.hidden = true;
      if (!source.naturalWidth) {
        source.onload = () => draw.current?.(values);
        return;
      }
      source.onload = null;
      try {
        if (!renderer) {
          const context = el.getContext("webgl2", { alpha: false, antialias: false });
          if (!context) return;
          renderer = new THREE.WebGLRenderer({ canvas: el, context });
          renderer.outputColorSpace = THREE.SRGBColorSpace;
          graph = new IntaglioRenderer();
          texture = markPhotoTexture(new THREE.Texture(source));
        }
        if (!graph || !texture) return;
        graph.render({ renderer, sourceTexture: texture, width: el.width, height: el.height,
          settings: { ...DEFAULT_SETTINGS, ...values }, target: null });
        el.hidden = false;
      } catch { fallback(); }
    };
    return () => {
      source.onload = null;
      draw.current = null;
      el.removeEventListener("webglcontextlost", fallback);
      graph?.dispose();
      texture?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => draw.current?.(settings), 90);
    return () => clearTimeout(timer);
  }, [settings]);

  return <div className="ci-print" data-proof={id} aria-hidden>
    <canvas ref={plate} width={480} height={600} hidden/>
    <Optics id={id === "opening" ? "develop" : id} t={id === "opening" ? .8 : t} values={settings}/>
    {["geometry", "export", "workspace", "object", "depth", "raw", "motion", "video", "proofs", "history", "batch", "draft", "titles", "watermark"].includes(id) &&
      <Illustration id={id} t={t}/>}
    {(id === "archive" || id === "portable") && <Packet project={id === "archive"} phase={.85}/>}
    {id === "opening" && <div className="ci-title">First Light</div>}
  </div>;
}

type ContentsProps = {
  jump: (ms: number) => void;
  close: () => void;
  preview: (shot: Frame) => void;
  at?: number;
  currentFrame?: Frame;
};

export function Contents({jump, close, preview, at = 0, currentFrame}: ContentsProps) {
  const playhead = currentFrame ?? (at < LEAD ? opening : sequence[Math.floor((at - LEAD) / BEAT)]);
  const [section, setSection] = useState(playhead && extras.includes(playhead) ? playhead.reel : "Chapters");
  const [search, find] = useState("");
  const [selected, select] = useState<Frame | undefined>(playhead);
  const panel = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const q = search.trim().toLowerCase();
  const results = useMemo(() => {
    if (!q) return section === "Chapters" ? chapters : extras.filter(s => s.reel === section);
    return [...chapters, ...extras].filter(s => [s.title, s.reel, s.text, ...s.features].join(" ").toLowerCase().includes(q));
  }, [q, section]);
  const shot = selected && results.includes(selected) ? selected : results[0];
  const isChapter = chapters.includes(shot);

  function activate(s: Frame) {
    if (chapters.includes(s)) jump(startOf(s));
    else preview(s);
  }

  useEffect(() => {
    const node = panel.current!;
    node.showModal();
    input.current?.focus({preventScroll: true});
    list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({block: "nearest"});
    return () => node.close();
  }, []);

  return <dialog ref={panel} className="op-index ci-index" aria-label="Film chapters"
    onCancel={e => { e.preventDefault(); close(); }}
    onKeyDown={e => {
      e.stopPropagation();
      if (e.key === "Escape") { e.preventDefault(); close(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") { e.preventDefault(); input.current?.select(); }
      if ((e.key === "ArrowDown" || e.key === "ArrowUp") && shot) {
        e.preventDefault();
        const next = e.target === input.current ? (e.key === "ArrowDown" ? 0 : results.length - 1) :
          results.indexOf(shot) + (e.key === "ArrowDown" ? 1 : -1);
        if (next < 0) input.current?.focus();
        else list.current?.querySelectorAll("button")[next]?.focus();
      }
    }}>
    <aside className="ci-proof">
      <div className="ci-mount">
        <div className="ci-strip">
          <svg className="ci-holes" aria-hidden viewBox="0 0 400 555" preserveAspectRatio="none">
            {[12,531].map(y => <g key={y}>
              {Array.from({length:14}, (_,i) => <rect key={i} x={16 + 27*i} y={y} width="17" height="12" rx="2.4"/>)}
            </g>)}
          </svg>
          <IndexProof shot={shot ?? opening}/>
        </div>
      </div>
      <div className="ci-caption">
        <h2>{shot?.title ?? "First Light"}</h2>
        <p>{!shot ? "Search by the name of a tool, a stock or a look." : isChapter ? narration[shot.id] ?? shot.text : shot.text}</p>
      </div>
    </aside>
    <div className="ci-browser">
      <div className="ci-search">
        <label>
          <IconSearch size={21} aria-hidden/>
          <input ref={input} placeholder="Find a tool, stock or effect" type="search" aria-label="Search the film" value={search}
            onChange={e => {find(e.currentTarget.value); select(undefined);}}
            onKeyDown={e => { if (e.key === "Enter" && !e.nativeEvent.isComposing && shot) activate(shot); }}/>
        </label>
        <button type="button" onClick={close} aria-label="Close chapters"><IconX size={21}/></button>
      </div>
      <div className="ci-sections" role="group" aria-label="Browse the film">
        {sections.map(name => <button type="button" aria-pressed={section === name && !q} key={name}
          onClick={() => {find(""); setSection(name); select(undefined);}}>{name}</button>)}
      </div>
      <div className="op-content ci-list" key={section + q} ref={list}>
        {results.map((s, i) => {
          const timed = chapters.includes(s);
          const group = groupOf(s);
          const active = s === shot;
          return <div key={s.reel + s.id}>
            {s !== opening && (!i || group !== groupOf(results[i - 1])) && <h3>{group}</h3>}
            <button type="button" aria-current={s === playhead || undefined} data-shown={active || undefined}
              onFocus={() => select(s)} onPointerMove={e => { if (e.pointerType === "mouse" && !active) select(s); }}
              onClick={() => activate(s)}>
              <span>{timed ? <IconPlayerPlayFilled size={13} aria-hidden/> : <IconArrowRight size={16} aria-hidden/>}</span>
              {s.title}
              {timed ? <time>{duration(startOf(s))}</time> : swatches.has(s.id) ?
                <i aria-hidden style={{background: swatches.get(s.id)}}/> : null}
            </button>
          </div>;
        })}
        {!shot && <div className="ci-empty" role="status">No matches found.
          <button type="button" onClick={() => { find(""); input.current?.focus(); }}>Clear search</button>
        </div>}
      </div>
    </div>
  </dialog>;
}

// Measured on the current output. This is a chroma distribution, not a
// decorative reticle. Sampling stays local to the film's preview surface.
// Sample the developed negative at instrument speed. One write into the
// phosphor buffer replaces thousands of separate coloured drawing calls.
function Scope({progress}:{progress:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  const source=useRef<CanvasRenderingContext2D|null>(null);
  const phosphor=useRef<ImageData|null>(null);
  const sampled=useRef<string | undefined>(undefined);
  const step=Math.round(progress*120);
  useEffect(()=>{
    const el=ref.current, src=el?.closest(".op-photo")?.querySelector<HTMLCanvasElement>("canvas");
    const g=el?.getContext("2d");
    if(!g||!src?.width)return;
    if(!source.current){
      const sample=document.createElement("canvas");
      sample.width=88;sample.height=110;
      source.current=sample.getContext("2d",{willReadFrequently:true});
    }
    const input=source.current;
    if(!input)return;
    if(phosphor.current && (sampled.current===src.dataset.revision || !canSample(src)))return;
    sampled.current=src.dataset.revision;
    input.drawImage(src,0,0,88,110);
    const data=input.getImageData(0,0,88,110).data;
    const trace=phosphor.current??=g.createImageData(400,400);
    const pixels=trace.data;
    pixels.fill(0);
    for(let i=0;i<data.length;i+=4){
      const r=data[i],green=data[i+1],b=data[i+2],y=.21*r+.72*green+.07*b;
      const x=Math.round(200+2.55*(b-y)), v=Math.round(200-2.55*(r-y));
      if(x<1||x>397||v<1||v>397)continue;
      for(let row=-1;row<=1;row++)for(let col=-1;col<=1;col++){
        const j=4*((v+row)*400+x+col);
        pixels[j]=r+32; pixels[j+1]=green+32; pixels[j+2]=b+32;
        pixels[j+3]+=row||col?34:98;
      }
    }
    g.putImageData(trace,0,0);
    g.lineWidth=1.4;g.strokeStyle="#fff4dc46";
    for(const r of [48,96,144,181]){
      g.beginPath();g.arc(200,200,r,0,Math.PI*2);g.stroke();
    }
    g.beginPath();g.moveTo(200,17);g.lineTo(200,383);g.moveTo(17,200);g.lineTo(383,200);g.stroke();
    g.save();g.translate(200,200);
    for(let n=0;n<96;n++){
      g.fillStyle=n%8?"#ffecc485":"#ffe9bd";
      g.fillRect(-1,-196,2,n%8?5:12);
      g.rotate(Math.PI/48);
    }
    g.rotate(-Math.PI*.5+Math.PI*step/120);
    g.fillStyle="#ff6024";g.fillRect(-4,-200,8,20);
    g.restore();
  },[step]);
  return <canvas className="op-scope" ref={ref} width={400} height={400} style={{background:"radial-gradient(circle at 41% 39%, #24252b, #0d1012 71%)"}}/>;
}

export function Illustration({id,t}:{id:string;t:number}){
  const phase=.5-.5*Math.cos(t*Math.PI);
  const css={"--arc":phase} as CSSProperties;
  if(id==="depth"||id==="object")return <SelectionFilm id={id} t={t}/>;
  if(id==="archive"||id==="portable")return <Packet project={id==="archive"} phase={phase}/>;
  if(id==="engine")return <PixelRelief progress={phase}/>;
  if(id==="grunge"&&!EFFECTS.some(e=>String(e.id)==="grunge"))return <Paper strength={phase}/>;
  if(id==="vector")return <Scope progress={t}/>;
  if(["titles","watermark","proofs","history","draft","export"].includes(id))return <PrintStudio id={id} t={t}/>;
  if(id==="layout")return <div className="op-graph" style={css}>
    {["Lift","Curve","Grade"].map((name,i)=><strong key={name} style={{transform:"translateY("+(i===0?phase*44:i===1?-phase*44:0)+"px)"}}>{name}</strong>)}
  </div>;
  if(id==="curves")return <PaintMarker/>;
  if(id==="workspace")return <div className="op-loupe" style={css}/>;
  if(id==="batch")return <div className="op-prints" style={css}><i/><i/><i/></div>;
  if(["video","motion"].includes(id))return <div className="op-track" style={css}><i/></div>;
  if(id==="geometry")return <div className="op-crop" style={css}/>;
  if(id==="raw")return <div className="op-mosaic" style={css}/>;
  return null;
}

export const narration:Record<string,string>={
  raw:"Develop a RAW file without ever sending it away.",
  workspace:"Check the lettering at full resolution.",
  geometry:"Level the horizon. Bring the verticals back into line.",
  split:"Slide between two treatments of the same frame.",
  develop:"Lift the wheel while holding detail in the wall.",
  curves:"Pull contrast out of a single colour channel.",
  mixer:"Change the paint without changing the street.",
  grade:"Let the shadows cool as the highlights warm up.",
  monochrome:"Let the silhouette carry the picture.",
  layout:"Change the order and you change the photograph.",
  vector:"Follow the colour as it moves across the scope.",
  lut:"Take a grade with you as a .cube file.",
  masks:"Move a pool of light across the bodywork.",
  brush:"Paint the light in. Erase the spill.",
  detail:"Bring the fine texture back into focus.",
  optics:"Decide where the light falls away.",
  glow:"Let bright edges spill into shadow.",
  film:"Try another stock without losing the edit.",
  tone:"Shape the way highlights roll into white.",
  grain:"Give the highlights and shadows different textures.",
  stock:"Build a stock of your own and save it.",
  stack:"Print a halftone into a pool of cyanotype.",
  "fx:ascii-studio":"Let the brightness of each patch pick a letter.",
  "fx:dither":"Make a handful of colours feel like hundreds.",
  "fx:risograph":"Pull the inks just out of register.",
  "fx:ripple":"Stop the wave where it catches the light.",
  exposure:"Let a second place appear in the reflections.",
  motion:"Give one part of a still photograph a pulse.",
  titles:"Set the type right on the photograph.",
  watermark:"Sign a corner or mark a proof.",
  proofs:"Try five variations. Keep one.",
  history:"Branch off without losing the original edit.",
  portable:"A .slvr carries your chosen settings to another photo. The original stays with you.",
  archive:"A .silvergrain keeps the original, masks, assets and history editable together.",
  draft:"Reopen your last edit on this device.",
  range:"Intersect hue with lightness to change just the sunlit plaster.",
  object:"A single point spreads across similar colours until it meets an edge.",
  depth:"A depth map separates the car from the wall. Soften the boundary with falloff.",
  halo:"A red highlight spills past its edge. Spread controls how far.",
  recipe:"One recipe moves the stock, contrast, grain and halation together.",
  grunge:"Layer stains and fibres at different scales to weather the print.",
  engine:"Metal accelerates Mac previews. WebGL 2 draws this film and handles fallback rendering.",
  math:"Add one stop and the renderer doubles the light in every channel.",
  local:"Just your photograph and the maths. Every edit runs locally, right through export.",
  export:"Save one photograph or a before-and-after set.",
  batch:"Give a whole series the same finish.",
  video:"Send the photograph out in motion.",
};

function Instrument({id,values}:{id:string;values:Partial<EditorSettings>}){
  if(id==="math") {
    const ev=values.brightness??0;
    return <div className="op-maths">2<sup>{ev.toFixed(2)}</sup> = {(2**ev).toFixed(2)}×</div>;
  }
  if(id==="recipe"||id==="halo"){
    const value=id==="recipe"?(values.recipeIntensity??0):(values.halation??0);
    return <div className="op-dose">{id==="recipe"?"Blockbuster":"Halation"}<i><b style={{width:100*value+"%"}}/></i>{Math.round(value*100)}%</div>;
  }
  if(id==="grade"&&values.colorGrading){
    const {shadows,midtones,highlights}=values.colorGrading;
    return <><div className="op-discs" aria-hidden>{[shadows,midtones,highlights].map(({h,s},i)=>
      <div key={i}><i style={{transform:"rotate("+h+"turn) translateY("+(-s*46)+"%)"}}><b/></i><span>{["Shadows","Midtones","Highlights"][i]}</span></div>
    )}</div><div className="op-balance">Balance<i><b style={{left:(50+50*values.colorGrading.balance)+"%"}}/></i></div></>;
  }
  if(id==="film"){
    const stock=FILM_EMULATIONS.find(s=>s.id===values.filmEmulation);
    return stock?<div key={stock.id} className="op-filmname"><span style={{background:stock.swatch}}/>{stock.name}</div>:null;
  }
  if(id==="curves"&&values.curvePoints) return <CurveStudy curves={values.curvePoints}/>;
  if(id==="develop"){
    const stops=values.brightness??0;
    return <div className="op-ev"><div className="op-meter"><i style={{left:(stops+2)*25+"%"}}/></div>{stops>0?"+":""}{stops.toFixed(2)} EV</div>;
  }
  return null;
}

export function Caption({shot,expanded,values}:{shot:Frame;expanded:boolean;values:Partial<EditorSettings>}){
  return <section className="op-story">
    {expanded&&<div className="op-chapter">{shot.reel}</div>}
    <h1>{shot.title}</h1>
    <p>{expanded?shot.text:narration[shot.id]??shot.text}</p>
    <Instrument id={shot.id} values={values}/>
    {expanded&&shot.id!=="curves"&&<ul>{shot.features.map((f,i)=><li key={i}>{f}</li>)}</ul>}
    {["batch","film","recipe","tone","grain","stock"].includes(shot.id)&&<small>Blue hour · rawsamples.ch via rawpy · CC BY-NC-SA 4.0 · Aurora · NASA Johnson Space Center, ISS030-E-122639</small>}
    {shot.id==="exposure"&&<small>Aurora · Image courtesy of the Earth Science and Remote Sensing Unit, NASA Johnson Space Center · ISS030-E-122639</small>}
  </section>;
}
