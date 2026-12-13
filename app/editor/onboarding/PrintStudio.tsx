import { memo, useId } from "react";
import mark from "../../components/brand/edgeprint.json";
import { clamp, ramp } from "./camera";
import { shutterRhythm } from "./score";

const ink = "#1c1818", bone = "#fff1d4", vermilion = "#ff5725";
const envelope = (t: number) => ramp(t, 0, .14) * (1 - ramp(t, .82, 1));

function Glint({ x, y, phase, size = 18 }: { x: number; y: number; phase: number; size?: number }) {
  if (phase <= 0 || phase >= 1) return null;
  return <path fill={bone} d="M0 -1 Q.06 -.1 .78 0 Q.06 .1 0 1 Q-.06 .1 -.78 0 Q-.06 -.1 0 -1"
    transform={`translate(${x} ${y}) rotate(${phase*70-36}) scale(${size*Math.sin(Math.PI*phase)})`}/>;
}

// The same knurled edge turns the halftone screen and the stamp. Cut all
// teeth in one path, outside the animation loop, with the index at twelve.
function mill(teeth:number, inner:number, outer:number, step=0){
  let d="";
  for(let i=0;i<teeth;i++){
    const a=(i+step)*2*Math.PI/teeth, x=Math.sin(a), y=-Math.cos(a);
    const radius=i%6?inner:inner-4;
    d+="M"+(x*radius).toFixed(2)+" "+(y*radius).toFixed(2)+"L"+(x*outer).toFixed(2)+" "+(y*outer).toFixed(2);
  }
  return d;
}
const ridges=mill(96,107,114), edges=mill(96,107,114,.31), stops=mill(60,84,88);

const Die=memo(function Die({uid}:{uid:string}){
  return <>
    <defs>
      <linearGradient id={uid+"-rim"} x1=".08" y1=".1" x2=".8" y2=".92">
        <stop stopColor="#ffe1ad"/><stop offset=".07" stopColor="#ff985c"/>
        <stop offset=".38" stopColor="#ff501a"/><stop offset=".8" stopColor="#e83d09"/>
        <stop offset="1" stopColor="#9c2207"/>
      </linearGradient>
      <radialGradient id={uid+"-palm"} cx=".39" cy=".23" r=".81">
        <stop stopColor="#ff9453"/><stop offset=".32" stopColor="#ff6325"/>
        <stop offset=".88" stopColor="#ed400c"/><stop offset="1" stopColor="#b32c09"/>
      </radialGradient>
    </defs>
    <circle r="116" cy="10" fill="#211312" stroke="#0b0706" strokeWidth="3"/>
    <circle r="116" cy="5" fill="#852207"/>
    <circle r="116" cy="3" fill="#b53610" stroke="#481107" strokeWidth="2"/>
    <circle r="116" fill={"url(#"+uid+"-rim)"} stroke="#641508" strokeWidth="2"/>
    <path d={edges} stroke="#ffd099" strokeWidth="2.2" opacity=".68"/>
    <path d={ridges} stroke="#661107" strokeWidth="2.6" opacity=".66"/>
    <circle r="101" stroke="#feae78" strokeWidth="2" fill={"url(#"+uid+"-rim)"}/>
    <circle r="94" stroke="#681a06" strokeWidth="2" fill="#231b1c"/>
    <path d={stops} stroke="#ede3d3" strokeWidth="2.5"/>
    <circle r="76" cy="-1" fill={"url(#"+uid+"-palm)"} stroke="#ffb16a" strokeWidth="2"/>
    <path d="M-12-100H12L0-81Z" fill={bone} stroke="#5e2414" strokeWidth="2"/>
    <circle r="70" stroke="#b03c13" fill="none" strokeWidth=".96"/>
    <circle r="68.6" stroke="#ffbc73" fill="none" strokeWidth=".85"/>
    <path transform="translate(-44 -41) scale(.88)" fillRule="evenodd" fill="#ffbd8f" d={mark.mark}/>
    <path transform="translate(-44 -44) scale(.88)" fillRule="evenodd" fill={ink} d={mark.mark}/>
    <path d="M-66-22Q-53-72 5-71Q-45-66-66-22" fill="#ffddac" opacity=".82"/>
  </>;
});

// The head matches the wheel before aligning with the corner. The impression
// is invisible until the 2.53 s contact in the score. It stays on the print.
function Signature({t,uid}:{t:number;uid:string}){
  const impact=t-.506, down=ramp(t,.35,.506), up=ramp(t,.54,.73);
  const lock=ramp(t,.12,.465), rise=ramp(t,.013,.205), out=ramp(t,.605,.876);
  const spring=impact>0?Math.sin(impact*76)*Math.exp(-impact*24):0;
  const lift=1-down+up;
  const x=488+178*lock+341*out;
  const y=662+185*lock+38*(1-rise)-91*Math.sin(lock*Math.PI)-143*out;
  const size=(.81+.32*lift-.065*spring)*rise;
  const dots=ramp(impact,0,.19);
  return <>
    {impact>=0&&<g transform="translate(616 797)" fillRule="evenodd">
      <path d={mark.mark} fill={ink} opacity=".71" transform="translate(0 3)"/>
      <path d={mark.mark} fill={bone}/>
    </g>}
    {impact>0&&dots<1&&<g transform="translate(666 847)">
      {Array.from({length:11},(_,i)=><path key={i} d="M-3 0L0 -14L3 0Z" fill={i%2?bone:vermilion}
        transform={`rotate(${i*360/11}) translate(0 ${-92-66*dots})`} opacity={1-dots}/>)}
    </g>}
    {rise>0&&out<1&&<g transform={`translate(${x} ${y}) scale(${size})`}>
      <circle cx={lift*9} cy={16+lift*28} r="117" fill="#0c0508" opacity={.54-.29*lift}/>
      <circle cy={12+lift*10} r="113" fill="#100506" opacity=".35"/>
      <g transform={`rotate(${-65*(1-lock)+spring*9+52*out})`}>
        <Die uid={uid}/>
      </g>
      <Glint x={-83} y={-78} phase={(t-.11)/.14} size={23}/>
    </g>}
  </>;
}

// A two-line nameplate, hand cut to fit the narrow strip of plaster between
// the window and the right edge. Both lines have the same optical width.
const glyphs = {
  F: "M0 100V0H64V22H25V40H57V61H25V100Z",
  I: "M0 0H25V100H0Z",
  R: "M0 100V0H44Q67 0 67 22V39Q67 54 54 58L70 100H43L30 64H25V100ZM25 21V44H35Q42 44 42 37V27Q42 21 35 21Z",
  E: "M0 100V0H64V22H25V39H58V60H25V78H64V100Z",
  B: "M0 100V0H42Q65 0 65 23V32Q65 45 54 49Q67 53 67 66V77Q67 100 44 100ZM24 20V40H34Q41 40 41 34V26Q41 20 34 20ZM24 59V80H35Q42 80 42 74V65Q42 59 35 59Z",
  D: "M0 100V0H37Q66 0 66 29V71Q66 100 37 100ZM25 22V78H32Q41 78 41 69V31Q41 22 32 22Z",
};
const letters = [
  ["F",0,0],["I",70,0],["R",102,0],["E",177,0],
  ["B",0,106],["I",73,106],["R",105,106],["D",180,106],
] as const;

const Poster=memo(function Poster({ time, uid }: { time: number; uid: string }) {
  // time spans the title and watermark shots. Keep the finished lettering
  // fixed on the same piece of paper while the camera bends towards its seal.
  const place = ramp(time, .31, .52);
  const guides = ramp(time, .16, .25) * (1 - ramp(time, .53, .62));
  const sheen = -90 + 520 * ramp(time, .52, .89);
  const mast = uid + "-mast";
  return <g opacity={1-ramp(time,3.92,4)}>
    <defs>
      <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
        <stop stopColor="#ff8251"/><stop offset=".09" stopColor={vermilion}/>
        <stop offset="1" stopColor="#f43a14"/>
      </linearGradient>
      <linearGradient id={uid+"-flare"} gradientUnits="userSpaceOnUse" x1={sheen} x2={sheen+51}>
        <stop stopColor={bone} stopOpacity="0"/><stop offset=".66" stopColor={bone} stopOpacity=".44"/>
        <stop offset="1" stopColor={bone} stopOpacity="0"/>
      </linearGradient>
      <g id={mast} fillRule="evenodd">
        {letters.map(([letter,x,y],i)=>{
          const arrive = clamp((time - .085 - i*.029)/.169);
          const drift = (1-arrive)**3 * (i<4 ? -160 : 160);
          const settle = Math.max(0,time-.254-i*.029);
          const kick = 6*Math.exp(-28*settle)*Math.sin(80*settle);
          return <path key={i} d={glyphs[letter]} opacity={ramp(arrive,0,.42)}
            transform={`translate(${x+drift} ${y+kick}) rotate(${(1-arrive)*12} 24 50)`}/>;
        })}
      </g>
    </defs>
    <g opacity={guides} stroke={bone} fill="none" strokeWidth="1.5">
      <path strokeDasharray="5 6" d="M56 347H780M751 30V453"/>
      <circle cx="751" cy="347" r="6" fill={vermilion} strokeWidth="2"/>
    </g>
    <g transform={`translate(${456-42*(1-place)} ${94+50*(1-place)}) skewX(-10) scale(1.19 1.18)`}>
      <use href={"#"+mast} transform="translate(-5 9)" fill={ink} stroke={ink} strokeWidth="7" strokeLinejoin="round"/>
      <use href={"#"+mast} transform="translate(-3 5)" fill="#9c260f" stroke="#9c260f" strokeWidth="5" strokeLinejoin="round"/>
      <use href={"#"+mast} fill={bone} stroke={bone} strokeWidth="5" strokeLinejoin="round"/>
      <use href={"#"+mast} fill={`url(#${uid})`}/>
      <use href={"#"+mast} fill={`url(#${uid}-flare)`}/>
      <Glint x={238} y={1} phase={(time-.72)/.17} size={26}/>
    </g>
    {time>=1&&<Signature t={time-1} uid={uid}/>}
  </g>;
});

// The crest follows the same trajectory and pressure profile as the brush
// points in the motion mask. The wheel and the window stay perfectly still.
const contour=Array.from({length:81},(_,i)=>{
  const u=i/80;
  return {x:(36+728*u).toFixed(1), u, y:580-140*Math.sin(2*u), pressure:.55+.45*Math.sin(Math.PI*u)};
});
function MotionPrint({ t, uid }: { t: number; uid:string }) {
  const crest=.11+1.02*t*t*(2-t);
  // Draw one family of parallel lines from one crest. The old five independent
  // paths recalculated all the pressure samples for every band on every frame.
  const line=contour.map(({u,x,y,pressure},i)=>{
    const d=u-crest;
    const wave=Math.abs(d)>.31?0:Math.cos(d*33)*Math.exp(-d*d*112);
    return (i?"L":"M")+x+" "+(y-29*pressure*wave).toFixed(1);
  }).join("");
  const x=36+728*crest, y=580-140*Math.sin(2*crest)-29*(.55+.45*Math.sin(Math.PI*crest));
  const radius=10+4*Math.sin(Math.PI*clamp(crest));
  const reveal=ramp(t,0,.12);
  return <g opacity={1-ramp(t,.82,1)} fill="none">
    <defs><path id={uid+"-trace"} d={line} pathLength="1"/></defs>
    {[-2,-1,0,1,2].map(band=><use key={band} href={"#"+uid+"-trace"} y={band*8}
      stroke={band===0?vermilion:bone} strokeWidth={band===0?3:1.4} opacity={reveal*(1-Math.abs(band)*.25)}
      strokeDasharray={`${ramp(t,0,.35)} 2`}/>)}
    <g transform={`translate(${x} ${y}) scale(${.33+.67*reveal})`}>
      <circle r={radius+3} cy="2.5" stroke={ink} strokeWidth="3" fill="#8a2811"/>
      <circle r={radius} stroke={bone} strokeWidth="2.5" fill={vermilion}/>
      <ellipse cx="-2" cy="-4" rx="4" ry="2" fill="#fff9"/>
    </g>
    {[23,42,59].map(i=><Glint key={i} x={Number(contour[i].x)} y={contour[i].y-35}
      phase={(crest-contour[i].u+.04)/.16}/>)}
  </g>;
}

// The halftone plate follows the travelling circular mask. Draw the rim
// only, retaining the renderer’s dot pitch and cyanotype below the glass.
function InkRim({ t }: { t: number }) {
  const p = ramp(t,0,1), arc = Math.sin(Math.PI*p);
  const x = 800*(.11+.68*p), y = 580-140*arc+50*p;
  const r = 210+60*arc;
  return <g transform={`translate(${x} ${y}) rotate(${20+25*p})`} opacity={envelope(t)}>
    <g transform={`scale(${r/100})`} fill="none">
      <circle cy="2.5" r="104.5" stroke="#070512" strokeWidth="14" opacity=".59"/>
      <circle r="104" stroke="#251827" strokeWidth="11"/>
      <circle r="99.6" stroke={bone} strokeWidth=".9"/>
      <circle r="110" stroke={vermilion} strokeWidth="8.5"/>
      <path d={edges} stroke="#ffdba5" strokeWidth="1.36"/>
      <path d={ridges} stroke="#6b240e" strokeWidth="1.54"/>
      <circle r="114.5" stroke="#792518" strokeWidth=".99"/>
      <path d="M-96 -47A107 107 0 0 1 -23 -104" stroke="#ffe4ba" strokeWidth="1.6"/>
    </g>
    {Array.from({length:4},(_,i)=><g key={i} transform={`rotate(${i*90}) translate(0 ${-r})`}>
      <path d="M-20 -21 H20 L0 7Z" stroke={ink} strokeWidth="1.75" fill={i?bone:vermilion}/>
      <path d="M-40 -8v-12m9 12v-6m62 6v-6m9 6v-12" stroke={bone} strokeWidth="2"/>
    </g>)}
  </g>;
}

// A small wink drawn only with the glyph set used by the live ASCII pass.
function Wink({ t }: { t: number }) {
  const enter = ramp(t,.13,.36), leave = ramp(t,.72,.94);
  const squeeze = ramp(t,.48,.54)*(1-ramp(t,.59,.67));
  const n = enter*(1-leave);
  if (!n) return null;
  const rows = [
    "   .:+**+:.   ",
    "  +:      :+  ",
    " #          # ",
    ".   @    @   .",
    ":   @    @   :",
    ":            :",
    ".  +      +  .",
    " #  +####+  # ",
    "  +:      :+  ",
    "   .:+**+:.   ",
  ];
  return <g transform={`translate(490 ${438+221*leave}) rotate(${-8+5*squeeze+30*leave}) scale(${(.7+.57*enter)*(1-.84*leave)})`} opacity={n}>
    <circle r="53" fill="#130d19" opacity=".88"/>
    <text fontSize="12" textAnchor="middle" fill="#ffba58" style={{fontFamily:"var(--font-brand-mono), monospace", whiteSpace:"pre"}}>
      {rows.map((row,i)=><tspan key={i} x="0" y={i*9-37}
        opacity={ramp(t,.13+i*.013,.24+i*.013)}>
        {squeeze>.5 && i===3 ? ".   @   :+.  ." : squeeze>.5 && i===4 ? ":   @        :" : row}
      </tspan>)}
    </text>
    <Glint x={42} y={-38} phase={(t-.45)/.22} size={14}/>
  </g>;
}

function DitherNotes({ t }: { t: number }) {
  return <g transform="translate(490 659)">
    {/* The little face folds into an ordered four-colour halftone at the
        hub. Each pin leaves the wheel on its own mallet note. */}
    <g transform={`rotate(${180*ramp(t,0,.49)})`}>
      {shutterRhythm.map((beat,i)=>{
        const start=(2.5+beat*60/96)/5;
        const u=ramp(t,.035+i*.043,.26+i*.043)*(1-ramp(t,start-.04,start+.02));
        if(!u)return null;
        const angle=90*i;
        return <g key={beat} transform={`rotate(${angle}) translate(${21+36*(1-u)} -21) scale(${u})`}>
          <path d="M-16-16H17V17H-16Z" fill={ink} opacity=".8"/>
          <path d="M-15-15H15V15H-15Z" fill={[bone,vermilion,"#65d9cf","#fff677"][i]}/>
          <path d="M-7-7H0V0H-7ZM0 0H7V7H0Z" fill={ink}/>
        </g>;
      })}
    </g>
    {shutterRhythm.map((beat,i)=>{
      const phase = (t*5-2.5-beat*60/96)/.78;
      if (phase<0||phase>1) return null;
      const a = [-1.1,-2.05,-.48,-1.54][i];
      const travel=1-(1-phase)**3;
      const x=[-21,-21,21,21][i]*(1-travel)+Math.cos(a)*199*travel;
      const y=[21,-21,-21,21][i]*(1-travel)+Math.sin(a)*199*travel;
      const scale=(1.45-phase)*(.46+.54*ramp(phase,0,.14));
      return <g key={beat} transform={`translate(${x} ${y}) scale(${scale})`}
        opacity={1-ramp(phase,.43,1)}>
        <path d="M-5 -25H5V-5H25V5H5V25H-5V5H-25V-5H-5Z" stroke={ink}
          strokeWidth="3" fill={[bone,vermilion,"#65d9cf","#fff677"][i]}/>
        <rect x="-5" y="-5" width="10" height="10" fill={bone}/>
      </g>;
    })}
  </g>;
}

// A bead of the orange ink hangs from the register pin. It leaves the
// crosshair, becomes the ripple source, then catches the first star.
function Bead({x,y,size=1}:{x:number;y:number;size?:number}){
  if(size<=0)return null;
  return <g transform={`translate(${x} ${y}) scale(${size})`}>
    <circle r="8.5" cy="2.4" fill="#3b0c06"/>
    <circle r="8" fill={vermilion} stroke={bone} strokeWidth="1.5"/>
    <ellipse cx="-2" cy="-3" rx="3.4" ry="1.9" fill="#ffc789" transform="rotate(-25)"/>
  </g>;
}

// Registration crosses converge on each paper knock in the score. Unlike
// the tone marks, they move with the ink layer rather than with the lens.
function Registration({ t }: { t: number }) {
  const release=ramp(t,.745,1);
  return <>
    <g opacity={envelope(t)} strokeWidth="2.2" fill="none">
      {[228,650].map((x,i)=><g key={x} transform={`translate(${x} 428)`}>
        <circle r="21" fill={bone} stroke={bone} opacity=".92"/>
        {["#ce2857","#007273",ink].map((colour,j)=>{
          const at=.23+j*1.25;
          const land=ramp(t*5,at-.23,at);
          if (!land) return null;
          const flight=Math.max(0,t*5-at);
          const slip=(1-land)*54+(j-2)*3*(1-ramp(t,.55,.72))-6*Math.exp(-flight*8)*Math.sin(flight*18);
          return <g key={j} stroke={colour} opacity={land} transform={`translate(${slip*(i?1:-1)} ${-slip*.45})`}>
            <circle r="14"/>
            <path d="M-26 0H26M0-26V26"/>
          </g>;
        })}
      </g>)}
    </g>
    <Bead x={650-250*release} y={428+72*release-54*Math.sin(Math.PI*release)}
      size={ramp(t,.604,.746)}/>
  </>;
}

function Ripple({ t }: { t: number }) {
  const phase=ramp(t,0,1);
  const drift=ramp(t,.68,1);
  return <g transform="translate(400 500)" fill="none">
    {[0,1,2].map(i=>{
      const u=ramp(t,.058+i*.15,.72+i*.135);
      const radius=9+215*u;
      return <g key={i} transform={`rotate(${u*130+i*123})`} opacity={(1-u)*ramp(u,0,.036)}>
        <circle r={radius} stroke={bone} strokeWidth="2.3" pathLength={1}
          strokeDasharray=".13 .11 .04 .4 .09 .23" strokeLinecap="round"/>
        <circle cx={radius} r={4.4-i*.6} fill={i===0?vermilion:bone}/>
      </g>;
    })}
    <Bead x={-204*drift} y={-51*drift-65*Math.sin(drift*Math.PI)}
      size={1+.41*Math.sin(phase*42)*Math.exp(-phase*8)}/>
  </g>;
}

const stars = [[324,449],[444,425],[537,458],[567,486],[585,435],[495,410]];
function DoubleExposure({ t }: { t: number }) {
  const p=ramp(t,0,1);
  const q=ramp(t,.05,.77)*(stars.length-1);
  const i=Math.min(stars.length-2,Math.floor(q));
  const a=stars[i], b=stars[i+1];
  const x=a[0]+(b[0]-a[0])*(q-i), y=a[1]+(b[1]-a[1])*(q-i);
  const lift=ramp(t,.77,1);
  // The light draws a constellation on the same moving plane as Aurora.
  return <g transform={`translate(${256*p-128} 0)`}>
    <g opacity={envelope(t)}>
      <path d={"M"+stars.slice(0,i+1).join("L")+"L"+x+" "+y} stroke={bone} opacity=".58" strokeWidth="1.1" fill="none"/>
      {stars.map(([sx,sy],j)=><g key={j} opacity={ramp(q,j-.24,j)}>
        <circle cx={sx} cy={sy} r="2.6" fill={bone}/>
        <Glint x={sx} y={sy} phase={(q-j+.16)/1.18} size={j%3?9:16}/>
      </g>)}
    </g>
    {/* Finish at the first visible point of the Motion Print line. */}
    <Bead x={x-507*lift} y={y+119*lift-49*Math.sin(lift*Math.PI)} size={1-.45*ramp(t,.04,.12)}/>
  </g>;
}

// The draft slips back out of its ink sleeve before the print runs.
function Sleeve({ t, uid }: { t: number; uid: string }) {
  const seat = ramp(t, .025, .234);
  const release = ramp(t, .59, .97);
  const settle = Math.max(0, t-.234);
  const spring = Math.exp(-settle*16)*Math.sin(settle*46);
  const y = 1110-621*(seat-release)-26*spring;
  if (y>1100) return null;
  const lip = "M0 0H325C348 0 340 45 400 45S452 0 475 0H800";
  const roll = 8*spring - 12*Math.sin(Math.PI*release);
  return <g transform={`translate(0 ${y})`}>
    <defs>
      <linearGradient id={uid+"-skin"} x1="0" x2=".87" y1="0" y2="1">
        <stop stopColor="#534e51"/>
        <stop offset=".44" stopColor="#29272d"/>
        <stop offset="1" stopColor="#15141a"/>
      </linearGradient>
      <linearGradient id={uid+"-tab"} x2="0" y2="1">
        <stop stopColor="#ff9958"/><stop offset=".09" stopColor="#ff642d"/>
        <stop offset=".68" stopColor="#ff541f"/><stop offset="1" stopColor="#ad300f"/>
      </linearGradient>
    </defs>
    <path d={lip} stroke="#100d1680" strokeWidth="21" fill="none"/>
    <g transform={`translate(666 14) rotate(${roll})`}>
      <rect x="-75" y="-90" width="150" height="145" rx="26" fill={`url(#${uid}-tab)`} stroke="#8f311b" strokeWidth="2"/>
      <path d="M-66 -79Q-58 -88 -47 -88H49Q60 -88 67 -78" stroke="#ffd1a0" strokeWidth="3" fill="none"/>
      {[-2,-1,0,1,2].map(i=><g key={i} transform={`translate(${i*14} -54)`}>
        <path d="M0 -10V10" stroke="#a5320f" strokeWidth="7" strokeLinecap="round"/>
        <path d="M3 -9V10" stroke="#ff975a" strokeWidth="2.5" strokeLinecap="round"/>
      </g>)}
    </g>
    <path d={lip+"V1000H0Z"} fill={`url(#${uid}-skin)`}/>
    <path d={lip} transform="translate(0 3)" stroke="#ffefd57a" strokeWidth="4" fill="none"/>
    <path d="M0 7L400 344L800 7V960H0Z" fill="#110c162d"/>
    <path d="M0 588L376 278Q400 260 424 278L800 588" fill={`url(#${uid}-skin)`} stroke="#ffefd534" strokeWidth="3"/>
    <path d="M15 7V568H785V7M0 27L317 296M800 27L483 296" fill="none"
      stroke="#ffefd564" strokeWidth="2" strokeDasharray="9 6"/>
    <path d="M0 13L400 351L800 13" stroke="#080408" strokeWidth="8" fill="none" opacity=".27"/>
    <path d="M0 9L400 347L800 9" stroke="#ffebc4" strokeWidth="3" fill="none" opacity=".23"/>
    <g transform={`translate(400 299) rotate(${spring*13}) scale(${1-.13*spring})`}>
      <circle r="72" cy="6" fill="#100b11aa"/>
      <circle r="70" fill={`url(#${uid}-tab)`} stroke="#ffa571" strokeWidth="3"/>
      <path d={ridges} transform="scale(.58)" stroke="#a72b08" strokeWidth="3"/>
      <circle r="58" fill="none" stroke="#a72b08" strokeWidth="2.5"/>
      <circle r="55.5" fill="none" stroke="#ff9560" strokeWidth="2.5"/>
      <path d="M-9 -54H9L0 -43Z" fill={bone}/>
      <path d={mark.mark} transform="translate(-46 -46) scale(.92)" fillRule="evenodd" fill={ink}/>
      <Glint x={-39} y={-50} phase={(t-.31)/.21} size={27}/>
    </g>
  </g>;
}

function PrintBorder({ t, uid }: { t: number; uid: string }) {
  const rise=ramp(t,0,.18);
  const bounce=Math.max(0,t-.18);
  const weight=32*rise+8*Math.sin(53*bounce)*Math.exp(-14*bounce);
  const beam=-360+1540*ramp(t,.16,.67);
  return <g>
    <defs>
      <linearGradient id={uid+"-paper"} x2=".5" y2="1">
        <stop stopColor="#fffcf4"/><stop offset="1" stopColor="#e8d8c1"/>
      </linearGradient>
      <linearGradient id={uid+"-gloss"} gradientUnits="userSpaceOnUse" x1={beam} x2={beam+325}
        gradientTransform="skewX(-21)">
        <stop stopColor="white" stopOpacity="0"/>
        <stop offset=".64" stopColor="#fffbea" stopOpacity=".22"/>
        <stop offset=".67" stopColor="white" stopOpacity=".07"/>
        <stop offset=".77" stopColor="white" stopOpacity=".17"/>
        <stop offset="1" stopColor="white" stopOpacity="0"/>
      </linearGradient>
    </defs>
    <rect width="800" height="1000" fill="none" stroke={`url(#${uid}-paper)`} strokeWidth={weight*2}/>
    <rect x={weight} y={weight} width={800-2*weight} height={1000-2*weight}
      fill="none" stroke="#4435286e" strokeWidth="2"/>
    <path d="M4 995V5H795" stroke="#fff" strokeWidth={2.4*rise} fill="none" opacity=".77"/>
    <path d="M4 996H796V4" stroke="#8c7354" strokeWidth={3.4*rise} fill="none" opacity=".64"/>
    <rect width="800" height="1000" fill={`url(#${uid}-gloss)`}/>
    <Glint x={740} y={838} phase={(t-.49)/.19} size={29}/>
  </g>;
}

export function PrintStudio({ id, t }: { id: string; t: number }) {
  const uid = "ink-" + useId().replace(/[^a-zA-Z0-9]/g, "");
  let plate;
  switch(id) {
    case "stack": plate=<InkRim t={t}/>; break;
    case "fx:ascii-studio": plate=<Wink t={t}/>; break;
    case "fx:dither": plate=<DitherNotes t={t}/>; break;
    case "fx:risograph": plate=<Registration t={t}/>; break;
    case "fx:ripple": plate=<Ripple t={t}/>; break;
    case "exposure": plate=<DoubleExposure t={t}/>; break;
    case "motion": plate=<MotionPrint t={t} uid={uid}/>; break;
    case "titles":
    case "watermark": plate=<Poster time={id==="titles"?t:t+1} uid={uid}/>; break;
    case "proofs": plate=<Poster time={2} uid={uid}/>; break;
    case "history":
    case "draft":
    case "export": plate=<>
      <g opacity={id==="history"?1-ramp(t,.09,.27):1}>
        <Poster time={2} uid={uid}/>
      </g>
      {id==="export"
        ? <PrintBorder t={t} uid={uid}/>
        : id==="draft"?<Sleeve t={t} uid={uid}/>:null}
    </>; break;
    default: return null;
  }
  return <svg viewBox="0 0 800 1000" width="100%" height="100%" aria-hidden="true"
    style={{position:"absolute",inset:0,zIndex:3,pointerEvents:"none",overflow:id==="watermark"?"visible":"hidden",
      ...(id==="watermark"||id==="titles"||id==="export"?{width:"180%",height:"180%",transformOrigin:"top left",transform:"scale(.55555556)"}:{})}}>
    {plate}
  </svg>;
}
