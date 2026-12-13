"use client";

import type {CSSProperties} from "react";
import {FILM_EMULATIONS} from "../../lib/filmEmulations";
import type { EditorSettings } from "../../types/editor";
import {EndPiece} from "./EndPiece";
import {Bench} from "./Bench";
import {PrintStudio} from "./PrintStudio";
import {type Frame} from "./Projection";
import {clamp, ramp} from "./camera";
import {RangeStudy} from "./RangeStudy";
import {Optics} from "./Optics";
import {StockRibbon} from "./StockRibbon";
import { Sparks } from "./PaperBurst";

const rad=(value:number)=>value*Math.PI/180;
const stop=(t:number)=>1-(1-clamp(t))**3;

type Cut={id:string;time:number;t:number;values:Partial<EditorSettings>};

// Between two edit states the sheet separates into registrations of the same
// image. The proof and batch movements place the adjacent exposures in depth.
function Plates({id,t,time}:Cut){
  const proof=["proofs","history","batch"].includes(id);
  const layer=id==="layout";
  const riso=id==="fx:risograph";
  if(!proof&&!layer&&!riso)return null;
  const u=proof&&time>=200&&time<=210?(time-200)/10:t;
  const amount=ramp(u,0,.22)*(1-ramp(u,.78,1));
  const batch=id==="batch";
  const history=id==="history";
  const stack=history?ramp(t,0,.245):0;
  const count=batch?[-1,1]:[-2,-1,1,2];
  if(riso)return <div className="mv-registration" aria-hidden>
    {[0,1].map(n=><i key={n} style={{transform:"translateX("+((n?1:-1)*amount*1.3)+"%)",opacity:.48*amount}}/>)}
  </div>;
  return <div aria-hidden className="mv-sheets">
    {count.map((n,i)=>{
      const pick=id==="proofs"&&Math.min(4,Math.floor(t*5))===n+2;
      const turn=stack*(1-stack);
      const x=n*amount*(batch?112:proof?104:19)*(1-stack)+(i-2.2)*16*turn;
      const y=n*(proof?6:9)*amount*(1-stack)-(4-i)*8*turn;
      const twist=history?(i-3)*11*turn:0;
      const tilt=batch?0:proof?Math.sin(n)*7*amount:0;
      const src=batch?(n<0?"/samples/blue-hour.png":"/samples/aurora.jpg"):"/demo.jpg";
      return <div key={n} style={{
        transform:"translate3d("+x+"%,"+(y-(pick?5:0))+"%,"+(-33*(5-i)*amount)+"px) rotateZ("+(tilt+twist)+"deg)",
        opacity:Math.min(1,amount*4)*(1-stack),
        borderColor:pick?"#ff7038":undefined,
        backgroundImage:"url("+src+")",
        filter:batch?"none":id==="history"?["grayscale(1)","sepia(1)","saturate(1.6)","hue-rotate(70deg)"][i]:"brightness("+2**(n*.49)+")"
      }}>{batch&&<Bath t={t} lane={n} src={src}/>}</div>
    })}
  </div>;
}

// A continuous line of wet emulsion develops the three prints from left to
// right. Each travelling bar is mounted in the plane of its own sheet.
function Bath({t,lane,src}:{t:number;lane:number;src:string}){
  const q=clamp((t-.17-.192*(lane+1))/.214);
  return <div className="fl-bath" aria-hidden style={{opacity:ramp(t,0,.16)*(1-ramp(t,.82,.99))}}>
    <i style={{backgroundImage:"url("+src+")",clipPath:"inset(0 0 0 "+q*100+"%)"}}/>
    <b style={{width:q*100+"%"}}/>
    <span style={{left:q*100+"%",opacity:ramp(q,0,.04)*(1-ramp(q,.96,1))}}>
      <em style={{transform:"rotate("+(700*q)+"deg)"}}/>
    </span>
  </div>;
}

// Snapshots wind back to the wheel. A click advances the detent one place
// and exposes the next stored treatment through a circular contact window.
function MemoryWheel({t}:{t:number}){
  const rise=ramp(t,.12,.32)*(1-ramp(t,.74,.96));
  const move=[.32,.455,.59,.724].reduce((q,start)=>q+ramp(t,start,start+.082),0);
  return <div aria-hidden className="fl-memory" style={{opacity:rise,
    transform:"scale("+(.56+.44*rise)+")"}}>
    <div style={{transform:"rotate("+(-72*move-90*(1-rise))+"deg)"}}>
      {["none","grayscale(1)","sepia(.92) contrast(1.3)","saturate(1.85)","hue-rotate(62deg)"].map((filter,i)=>{
        const theta=rad(72*i);
        const picked=1-clamp(Math.abs(i-move));
        return <i key={i} style={{left:50+38*Math.sin(theta)+"%",top:50-38*Math.cos(theta)+"%",
          transform:"translate(-50%,-50%) rotate("+(72*move+90*(1-rise))+"deg) scale("+(1+.12*picked)+")",
          borderColor:picked>.55?"#ff6326":"#f3dcbc"}}><b style={{filter}}/></i>
      })}
    </div>
    <span/>
  </div>;
}

export function OnNegative(props:Cut){
  const {id,t,values}=props;
  return <>
    <Plates {...props}/>
    {id==="batch"&&<Bath t={t} lane={0} src="/demo.jpg"/>}
    {id==="history"&&<MemoryWheel t={t}/>}
    {id==="range"&&<RangeStudy t={t}/>}
    <Optics id={id} t={t} values={values}/>
    <div className="mv-gloss" aria-hidden/>
    {(id==="mixer"||id==="grade"||id==="fx:risograph")&&<Sparks id={id} seconds={5*t}/>}
    <Bench id={id} t={t} angle={values.rotate??0}/>
    {id==="local" ? (t<.104 || t>=.688 ? <PrintStudio id="export" t={1}/> : <EndPiece t={t}/>) : <PrintStudio id={id} t={t}/>}
    {id==="raw"&&<div className="mv-raw" style={{clipPath:"inset(0 0 0 "+100*ramp(t,0,1)+"%)"}}/>}
  </>;
}

// An out-of-focus aperture is a physical gobo on the surface behind the print.
// Its axis and reflected colour both follow the camera.
export function Table({time,frame}:{time:number;frame?:Frame}){
  const angle=rad(7*time);
  const flow={
    "--swing":(20*Math.cos(angle))+"deg",
    "--bounce":(Math.sin(angle)*24)+"%",
  } as CSSProperties;
  const scenery=frame?.reel;
  return <div className="mv-table" style={flow} aria-hidden data-set={scenery}>
    <div className="mv-daylight"/><div className="mv-edge"/>
  </div>;
}

// Keep the camera on the edit. Short phrases name the useful difference
// between two consecutive images, with more detail available on pause.
const script: Record<string,[string,string?,("feature"|"detail"|"quiet"|"ink")?]>={
  first:["Firebird","Watch the wheel emerge from the shadows.","feature"],
  silver:["Silver",undefined,"ink"],amber:["Amber",undefined,"ink"],
  raw:["RAW files","Recover detail from the shadows. Keep the highlights on the wall.","feature"],
  workspace:["Look closer","Check focus on the tiny lettering above the tyre."],
  geometry:["Straighten","Line the window up with the grid."],
  split:["Side by side","One frame, two treatments.","quiet"],
  develop:["Exposure","A little more light brings back the tread.","feature"],
  curves:["Tone curve","Bend the blue channel to cool the dark paint.","quiet"],
  mixer:["Colour mixer","Follow the green as it shifts around the wheel."],
  grade:["Colour wheels","Cool the shadows. Keep the glow on the wall."],
  monochrome:["Black & white","Take the colour away. Look at the silhouette.","ink"],
  layout:["Edit order","A curve before a grade gives a different result from one after it."],
  vector:["Vectorscope","Watch the colours spread out as saturation rises."],
  lut:["Colour lookup","Save the grade as a .cube file to use on another frame."],
  masks:["Local light","Only the area inside the mask changes.","feature"],
  range:["Range masks","Where warm meets bright, the plaster lights up.","quiet"],
  object:["Object mask","Pick a point. Similar colours join the selection until it meets an edge."],
  depth:["Depth mask","A depth map separates the car from the wall. Falloff softens the boundary."],
  brush:["Brush","Paint light onto the badge and erase the spill.","quiet"],
  detail:["Fine detail","Look at the edges of the lettering as they sharpen.","quiet"],
  optics:["Direct the light","Move the light source. Watch the flare follow."],
  halo:["Halation","Red light bleeds past a bright edge. Spread sets its reach.","ink"],
  glow:["Bloom","The brightest edges soften into the shadows.","quiet"],
  film:["Film","Three stocks on one frame.","feature"],
  recipe:["Recipes","Apply grain, contrast, halation and stock in one go."],
  tone:["Film response","Ease bright tones into white.","quiet"],
  grain:["Silver grain","Watch the grain change as the glass crosses from plaster to paint.","quiet"],
  stock:["Your own stock","Choose how the grain responds to light. Set the colour of the halo."],
  grunge:["Grunge","Build up stains and paper fibres at different scales.","feature"],
  stack:["Two inks","Stack halftone dots over cyanotype.","quiet"],
  "fx:ascii-studio":["ASCII","Each patch of light picks a character.","ink"],
  "fx:dither":["Dither","Place dots of pure colour close enough to blend.","ink"],
  "fx:risograph":["Risograph","Pull the inks just out of register.","ink"],
  "fx:ripple":["Ripple","Freeze the wave as it catches the light.","quiet"],
  exposure:["Double exposure","The aurora meets the Firebird in the reflections."],
  motion:["Motion Print","Give one part of a still photograph a pulse."],
  titles:["Set the type","Two lines. Just enough room above the bonnet.","quiet"],
  watermark:["Sign the print","Tuck a watermark into the corner.","quiet"],
  proofs:["Five proofs","Compare changes in exposure before you commit.","quiet"],
  history:["Snapshots","Keep a favourite edit. Come back to it anytime."],
  portable:["Save a recipe","A .slvr takes your settings to another photograph. The original stays with you."],
  archive:["Save as Project","A .silvergrain keeps the original, masks, assets and edit history together."],
  draft:["Local drafts","Even a half-finished edit has a home on this device."],
  export:["The final print","Export the finished piece, or pair it with the original."],
  batch:["Batch export","Give the whole series the same treatment.","quiet"],
  video:["On a loop","Export your Motion Print as a video.","quiet"],
  engine:["On your GPU","Watch the bright pixels rise. WebGL 2 draws this film. Metal powers Mac previews."],
  math:["One stop","One extra stop doubles the light in each colour channel."],
};

function FilmGauge({value,label}:{value:number;label:string}){
  return <div className="fl-gauge">
    <span>{label}</span>
    <svg viewBox="0 0 100 16" aria-hidden>
      <path d="M3 8H97" stroke="#ffeadb6b" strokeWidth="10" strokeLinecap="round"/>
      <path d="M3 8H97" stroke="#ff5d28" strokeWidth="10" strokeLinecap="round" pathLength={1} strokeDasharray={value+" 2"}/>
      {Array.from({length:21},(_,i)=><path key={i} stroke="#150b06" opacity=".7" d={"M"+(3+i*4.7)+" 3v"+(i%5?3:6)}/>)}
      <circle cx={3+94*value} cy="8" fill="#fff6df" r="6" stroke="#562417" strokeWidth=".8"/>
    </svg>
    <b>{Math.round(100*value)}%</b>
  </div>;
}

// Keep the prepared textures across pause and resume. Leave the original
// negative available for inspection while the strip is parked offscreen.
export function Ribbon({time,paused}:{time:number;paused:boolean}){
  const opacity=ramp(time,124.35,125.55)*(1-ramp(time,148.95,150));
  return <div className="mv-stock" style={{opacity,visibility:paused?"hidden":"visible"}} aria-hidden>
    <StockRibbon time={Math.max(-.65,time-125)}/>
  </div>;
}

export function Super({time,frame,values,ev}:{time:number;frame?:Frame;values:Partial<EditorSettings>;ev:number}){
  const id=frame?.id??(time<5?"first":time<7.75?"silver":"amber");
  const [label,copy,kind="detail"]=script[id]??[frame?.title,frame?.text];
  const stock=id==="film"?FILM_EMULATIONS.find(f=>f.id===values.filmEmulation):undefined;
  const exposure=values.brightness??0;
  const ratio=id==="halo"?values.halation:id==="recipe"?values.recipeIntensity:id==="lut"?values.lutStrength:undefined;
  const elapsed=frame?time%5:id==="first"?time-1.14:id==="amber"?time-7.75:time-5;
  const length=id==="first"?3.86:id==="silver"?2.75:id==="amber"?2.25:id==="export"?2.9:5;
  const settle=ramp(elapsed,.12,.64);
  const exit=ramp(elapsed,length-.64,length-.05);
  if(id==="local")return null;
  const credit=id==="exposure"?"Aurora · NASA JSC · ISS030-E-122639":
    id==="batch"?"Blue hour · rawsamples.ch via rawpy · CC BY-NC-SA 4.0   /   Aurora · NASA JSC":undefined;
  return <>
    <div className="mv-shade" data-cue={id} style={id==="export"?{opacity:1-exit}:undefined}/>
    <section className="fl-type" data-kind={kind} data-cue={id} style={{opacity:settle*(1-exit)}}>
      {id==="first"&&<div className="fl-reading">
        <span style={{rotate:(ev*55)+"deg"}}/>{ev>0?"+":""}{ev.toFixed(2)} EV
      </div>}
      <h1 aria-label={label}>{label?.split(" ").map((word,i)=>{
        const move=1-stop((elapsed-.12-.046*i)/.59);
        return <span key={i} style={{transform:"translateY("+(Math.round(14*move)-exit*5)+"%) rotate("+(-3*move)+"deg)"}}>{word}</span>;
      })}</h1>
      {copy&&<p style={{opacity:ramp(elapsed,.26,.78)}}>{copy}</p>}
      {id==="math"&&<strong className="fl-math">+{Number(exposure.toFixed(2))} EV = {Number((2**exposure).toFixed(2))}×</strong>}
      {stock&&<div className="fl-stock" key={stock.id}>
        <i style={{background:stock.swatch}}/>{stock.name}
      </div>}
      {ratio!==undefined&&<FilmGauge label={id==="recipe"?"Blockbuster":"Strength"} value={ratio}/>}
    </section>
    {credit&&<small className="mv-credit">{credit}</small>}
  </>;
}
