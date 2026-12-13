"use client";

import { memo, useId } from "react";
import type { EditorSettings } from "../../types/editor";
import { sampleMonotoneCurve } from "../../utils/spline";
import { shutterRhythm } from "./score";
import { shotSettings } from "./shots";
import { radialGeometry } from "../../lib/maskGeometry";

type Frame = { id: string; t: number; values: Partial<EditorSettings> };
const paper = "#fff8e8", ink = "#141418", orange = "#ff5c2e";
const rad = Math.PI / 180;
const wheel = "translate(490 659)";

function ease(t: number) {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
}

// The tyre doubles as an optical dial. Angles start at twelve o'clock.
function polar(r: number, angle: number) {
  return [r * Math.sin(rad * angle), -r * Math.cos(rad * angle)];
}

function arc(r: number, from: number, to: number) {
  return `M${polar(r, from)}A${r} ${r} 0 ${Math.abs(to-from)>180?1:0} ${to>from?1:0} ${polar(r, to)}`;
}

function graduation(radius: number, count: number, major: number, minor: number, interval: number) {
  return Array.from({length:count}, (_,i)=>{
    const angle = i * 360 / count;
    const point = (r:number) => polar(r,angle).map(n=>n.toFixed(2)).join(",");
    return `M${point(radius)}L${point(radius-(i%interval?minor:major))}`;
  }).join("");
}

const flutes = graduation(196, 192, 6, 6, 1);
const scale = graduation(171, 120, 8, 3.2, 5);
const silverScale = graduation(125,60,6,2,5);
const shortScale = graduation(47, 48, 4, 2, 6);
const rgb = ["#ff5f41", "#8ce9a0", "#6fbaff"];
// Read the same immutable dab sequence as the mask renderer. A pen keeps
// moving between dabs, even when the raster only needs the latest one.
const pathMask = shotSettings("brush", 1).masks?.[0];
const dabs = pathMask?.type === "brush" ? pathMask.params.strokes : [];
const liftOff = dabs.findIndex(dab => dab.mode === "erase");
const contacts = [.54, 1.33, 1.91, 2.41, 2.96, 3.74];
const impact = (seconds: number, at: number) =>
  ease((seconds - at + .07) / .07) * (1 - ease((seconds - at) / .24));

const Surfaces = memo(function Surfaces({uid}:{uid:string}){
  return <defs>
    <linearGradient id={uid+"steel"} x1=".18" x2=".89" y1="0" y2=".96">
      <stop stopColor="#fff4db"/>
      <stop offset=".13" stopColor="#858a87"/>
      <stop offset=".22" stopColor="#312f32"/>
      <stop offset=".43" stopColor="#a2bcc7"/>
      <stop offset=".52" stopColor="#fff7dd"/>
      <stop offset=".57" stopColor="#735d4f"/>
      <stop offset=".81" stopColor="#261f22"/>
      <stop offset="1" stopColor="#b6987f"/>
    </linearGradient>
    <linearGradient id={uid+"case"} x2=".41" y2="1">
      <stop stopColor="#575557"/><stop offset=".18" stopColor="#2d2c30"/>
      <stop offset=".65" stopColor="#19171c"/><stop offset="1" stopColor="#312929"/>
    </linearGradient>
    <linearGradient id={uid+"ceramic"} x2=".5" y2="1">
      <stop stopColor="#ff975d"/><stop offset=".27" stopColor="#ff5722"/>
      <stop offset=".72" stopColor="#fa4119"/><stop offset="1" stopColor="#a4210d"/>
    </linearGradient>
    <radialGradient id={uid+"glass"} cx=".29" cy=".06" r=".93">
      <stop stopColor="#d7faff" stopOpacity=".24"/>
      <stop offset=".38" stopColor="#8ac4ea" stopOpacity=".02"/>
      <stop offset=".75" stopColor="#232129" stopOpacity=".02"/>
      <stop offset="1" stopColor="#ffc886" stopOpacity=".14"/>
    </radialGradient>
    <radialGradient id={uid+"heat"}>
      <stop stopColor="#fffbd6"/><stop offset=".09" stopColor="#ffd487" stopOpacity=".92"/>
      <stop offset=".34" stopColor="#ff7d31" stopOpacity=".48"/><stop offset="1" stopColor="#ed3212" stopOpacity="0"/>
    </radialGradient>
  </defs>;
});

// A spun metal ring with a recessed black seat. Each side has its own key
// light. A second set of grooves, offset half a tooth, catches the sun.
const Housing = memo(function Housing({uid}: {uid:string}){
  const steel = `url(#${uid}steel)`;
  return <g>
    <defs>
      <path id={uid+"etch"} d="M-119 143A186 186 0 0 0 119 143"/>
    </defs>
    <circle cy="8" r="187" stroke="#05030a" opacity=".22" strokeWidth="44"/>
    <circle cy="4" r="187" stroke="#08060a" opacity=".7" strokeWidth="32"/>
    <circle r="186" stroke={steel} strokeWidth="26"/>
    <circle r="186" stroke={ink} strokeWidth="24"/>
    <circle r="193" stroke={`url(#${uid}ceramic)`} strokeWidth="8"/>
    <path d={flutes} stroke="#711b12" opacity=".76" strokeWidth="2.5" strokeLinecap="butt"/>
    <path d={flutes} transform="rotate(.54)" stroke="#ffba7f" strokeWidth="1.25" opacity=".8" strokeLinecap="butt"/>
    <circle r="183" stroke={`url(#${uid}case)`} strokeWidth="10"/>
    <text fill={paper} stroke="none" fontWeight="690" fontSize="7.6" letterSpacing="2" textAnchor="middle">
      <textPath href={"#"+uid+"etch"} startOffset="50%">SILVERGRAIN</textPath>
    </text>
    <circle r="188" stroke={steel} strokeWidth="1.3"/>
    <circle r="176" stroke={steel} strokeWidth="2.6"/>
    <circle r="173" stroke="#110e12" strokeWidth="2"/>
    <path d={scale} stroke={paper} strokeWidth="1.2" opacity=".7"/>
    {[45,135,225,315].map(a=><g key={a} transform={`rotate(${a}) translate(0 -183)`}>
      <circle r="3.6" fill="#131316" stroke={steel} strokeWidth=".85"/>
      <path d="M-1.6 1.6L1.6 -1.6" stroke="#746f68" strokeWidth="1.4"/>
    </g>)}
  </g>;
});

function Index({ x, y, colour = orange, size = 6 }: { x: number; y: number; colour?: string; size?: number }) {
  return <g stroke="none" transform={`translate(${x} ${y}) scale(${size/10})`}>
    <circle cy="4" r="13.6" fill="#08050c" opacity=".37"/>
    <circle cy="2" r="13" fill="#130f11"/>
    <circle r="12.2" fill="#635954" stroke="#f9f1d9" strokeWidth="1"/>
    <circle r="10.6" fill={ink}/>
    <circle cy=".6" r="9.4" fill={colour}/>
    <path d="M-8 5Q0 10 8 5Q0 16-8 5Z" fill="#461c0b" opacity=".33"/>
    <path d="M-8 -2Q-5 -11 4 -7" stroke={paper} strokeWidth="2" opacity=".62"/>
    <ellipse transform="rotate(-29 -3 -4)" cx="-3" cy="-4" rx="3.5" ry="1.9" fill="#fff" opacity=".58"/>
  </g>;
}

// A brief caustic on a bevel. The shape tracks the mark, even after seeking.
function Glint({x,y,energy}:{x:number;y:number;energy:number}){
  if(energy <= .01)return null;
  return <path transform={`translate(${x} ${y}) scale(${energy})`} stroke="none" fill="#fffde8"
    d="M0-18Q1-2 23 0Q1 1 0 18Q-1 1-23 0Q-1-2 0-18Z"/>;
}

// Trace the bowed edge of the Firestone badge on the uncropped negative.
// Filtering the photograph inside this cutout preserves the type counters
// and irregular edges. No separate drawing of the lettering is needed.
const BadgeLight = memo(function BadgeLight({ warm, uid }: { warm: boolean; uid: string }) {
  const lens = uid+"-diffusion";
  return <g stroke="none">
    <defs>
      <clipPath id={uid+"-badge"}>
        <path d="M432 429Q483 435 534 426L537 450Q484 443 434 453Z"/>
      </clipPath>
      <filter id={lens} filterUnits="userSpaceOnUse" x="345" y="336" width="280" height="208"
        colorInterpolationFilters="sRGB">
        {/* Isolate highlights in the enamel and leave the black letters clear. */}
        <feColorMatrix type="matrix" result="light" values={warm
          ? "0 0 0 0 1  0 0 0 0 .09  0 0 0 0 .015  0 0 0 1 0"
          : "0 0 0 0 1  0 0 0 0 .99  0 0 0 0 .94  0 0 0 1 0"}/>
        <feColorMatrix in="SourceGraphic" type="matrix" result="threshold"
          values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  2.2 2.1 .7 0 -2.94"/>
        <feComposite in="light" in2="threshold" operator="in" result="source"/>
        <feGaussianBlur in="source" stdDeviation={warm?2.7:11} result="near"/>
        <feGaussianBlur in="source" stdDeviation={warm?6:26} result="far"/>
        <feComposite in="near" in2="far" operator="arithmetic" k2={warm?1.9:.83} k3={warm?.67:1.1} result="wash"/>
        {warm && <feComposite in="wash" in2="threshold" operator="out"/>}
      </filter>
    </defs>
    <g filter={`url(#${lens})`}>
      <image href="/demo.jpg" width="800" height="1000" clipPath={`url(#${uid}-badge)`}/>
    </g>
  </g>;
});

function BadgeStudy({ warm, uid, t }: { warm: boolean; uid: string; t: number }) {
  // Halation passes from letter to letter. Bloom gathers at the centre,
  // then pools over the curved paint as the diffuser opens.
  const p = ease(t/.83);
  const edge = 399+194*p;
  const aperture = uid+"-spread";
  return <g stroke="none">
    <defs>
      {warm
        ? <linearGradient id={aperture} gradientUnits="userSpaceOnUse" x1={edge-47} x2={edge}>
            <stop stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
          </linearGradient>
        : <radialGradient id={aperture} gradientUnits="userSpaceOnUse" cx="485" cy="439" r={8+159*p}>
            <stop offset=".48" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/>
          </radialGradient>}
      <mask id={uid+"-gate"} maskUnits="userSpaceOnUse" x="345" y="336" width="280" height="208">
        <rect x="345" y="336" width="280" height="208" fill={`url(#${aperture})`}/>
      </mask>
    </defs>
    <g mask={`url(#${uid}-gate)`} opacity={warm?.94:.38+.51*p}>
      <BadgeLight warm={warm} uid={uid}/>
    </g>
    <g transform="translate(485 439) rotate(-2)" fill="none" strokeLinecap="round">
      {warm
        ? <g transform={`translate(${(p-.5)*116} 0)`} opacity={Math.sin(Math.PI*p)}>
            <path d="M0-32V-16M0 16V32" stroke={ink} strokeWidth="3.1"/>
            <path d="M0-32V-16M0 16V32" stroke={orange} strokeWidth="1.65"/>
            <Index x={0} y={-31} size={3.7}/>
          </g>
        : [-1,1].map(side=>{
            const r = 68+30*p;
            const span = 11+29*p;
            return <g key={side} transform={`scale(${side} 1)`} opacity={.94*Math.sin(Math.PI*p)}>
              <path d={arc(r,90-span,90+span)} stroke={ink} strokeWidth="4.2"/>
              <path d={arc(r,90-span,90+span)} stroke={`url(#${uid}steel)`} strokeWidth="3.3"/>
              <path d={arc(r-3,90-span,90+span)} stroke={paper} strokeWidth="2.5" strokeLinecap="butt" strokeDasharray=".55 3.6"/>
              <Index x={r} y={0} size={4.1} colour={paper}/>
            </g>;
          })}
    </g>
  </g>;
}

// When the upper octave lands, each of the three coloured lamps divides
// into two. They follow the rim to the shadow end of the next shot's graph.
function DoubleLight({ t }: { t: number }) {
  const split = ease((t-.3)/.18);
  const release = ease((t-.64)/.28);
  return <g transform={wheel}>
    {rgb.map((colour, i) => {
      const appear = ease((t-.05-i*.04)/.15);
      const travel = ease((t-.64-i*.034)/.29);
      const x = (i-1)*48*(1-travel)-380*travel;
      const y = 73+97*Math.sin(Math.PI*travel)-34*travel;
      const spring = impact(5*t,1.6+i*.093);
      const gap = (12*split+3*spring)*(1-travel);
      return <g key={colour} opacity={appear} transform={`translate(${x} ${y}) scale(${appear})`}>
        <path d={`M${-gap} 0H${gap+.01}`} stroke="#bba996" strokeWidth="25" />
        <path d={`M${-gap} 0H${gap+.01}`} stroke="#131117" strokeWidth="23" />
        <Index x={-gap} y={0} size={7.8} colour={colour}/>
        {gap>0&&<Index x={gap} y={0} size={7.8} colour={colour}/>}
        <Glint x={gap+4} y={-6} energy={.63*spring}/>
      </g>;
    })}
    <circle cx="-380" cy="39" r="11" fill={orange} opacity={release**8} stroke={ink}/>
  </g>;
}

// The plotted trace comes from the editor's own interpolator. Keep the
// master as a reference thread, then put the blue shadow lift on top.
function BlueCurve({ points, t }: { points: NonNullable<EditorSettings["curvePoints"]>; t:number }) {
  const px = (x:number) => 110 + x*580, py = (y:number) => 698 - y*288;
  const samples = sampleMonotoneCurve(points.blue, 113);
  const path = (data:Float32Array) => Array.from(data,(y,j) =>
    (j?"L":"M")+px(j/112).toFixed(1)+" "+py(y).toFixed(1)).join("");
  const line = path(samples);
  const progress = ease(t/.53);
  const trace = 1-ease((t-.53)/.37);
  const k = Math.round(112 * Math.min(progress,trace));
  const shadow = points.blue[0].y;
  const anchor = points.blue[1];
  const lift = py(shadow);
  return <>
    <g strokeDasharray={`${progress} 2`}>
      <path d="M110 698L690 410" pathLength={1} stroke={ink} strokeWidth="3" opacity=".54"/>
      <path d={path(sampleMonotoneCurve(points.master,113))} pathLength={1} stroke={paper} opacity=".84" strokeWidth="2"/>
      <path d={line} pathLength={1} transform="translate(0 4)" opacity=".48" stroke={ink} strokeWidth="9"/>
      <path d={line} pathLength={1} stroke="#081122" strokeWidth="7.1"/>
      <path d={line} pathLength={1} stroke={rgb[2]} strokeWidth="5.2"/>
      <path d={line} pathLength={1} transform="translate(0 -1.4)" stroke="#fffde8" opacity=".77" strokeWidth="1"/>
    </g>
    <g opacity={ease((progress-.71)/.12)}>
      <path d={`M${px(anchor.x)} ${py(anchor.x)}V${py(anchor.y)}`} stroke="#c1baa3" strokeWidth="4"/>
      <Index x={px(anchor.x)} y={py(anchor.y)} colour={rgb[2]} size={10}/>
    </g>
    <path d={`M110 698V${lift}`} stroke="#c1baa3" strokeWidth="7"/>
    <Index x={110} y={698} size={8}/>
    <Index x={110} y={lift} colour={rgb[2]} size={8+3*impact(5*t,4.49)}/>
    <g opacity={ease((progress-.87)/.13)}><Index x={690} y={410} size={8}/></g>
    <Glint x={px(k/112)} y={py(samples[k])} energy={.86*Math.sin(Math.PI*Math.min(progress,trace))}/>
  </>;
}

function Marks({ id, values: v, t, uid }: Frame & { uid: string }) {
  const trace = ease(t / .34);
  const steel = `url(#${uid}steel)`;
  const ceramic = `url(#${uid}ceramic)`;
  const glass = `url(#${uid}glass)`;
  const heat = `url(#${uid}heat)`;
  if (id === "develop" || id === "math") {
    const stops = v.brightness ?? 0;
    const a = 60 * stops;
    const [x,y] = polar(182,a);
    const [gx,gy] = polar(188,-84+168*trace);
    const knock = id==="math" ? impact(5*t,1.6)
      : contacts.reduce((peak, cue) => Math.max(peak,impact(5*t,cue)),0);
    return <>
      <g transform={wheel} opacity={id==="math" ? ease((1-t)/.29) : 1}>
        <g transform={`scale(${1+(id==="develop"?.11:0)*(1-trace)})`}>
          <Housing uid={uid}/>
          <path d={arc(183,-91,91)} stroke="#0c0a0d" strokeWidth="6.2"/>
          <path d={arc(183,0,a)} strokeWidth="4.3" stroke={orange}/>
          {[-1,-.5,0,.5,1].map(n=><text key={n} transform={`rotate(${60*n})`} y="-145" textAnchor="middle"
            fontSize="12" fontWeight="680" fill={paper} stroke={ink} strokeWidth="2" paintOrder="stroke">
            {n===0?"0":(n>0?"+":"−")+Math.abs(n)}
          </text>)}
          <g transform={`rotate(${a})`} fill={paper} stroke={ink} strokeWidth="1">
            <path d="M-6-170H6L0-159Z"/>
          </g>
          <Index x={x} y={y} size={8.5+2.8*knock}/>
          <Glint x={x-5} y={y-6} energy={.52*knock}/>
          <Glint x={gx} y={gy} energy={Math.sin(Math.PI*trace)}/>
        </g>
        <g transform="translate(0 -66)" stroke="none">
          <rect x="-59" y="-21" width="118" height="45" rx="22.5" fill="#050408" opacity=".65"/>
          <rect x="-57" y="-22" width="114" height="43" rx="21.5" fill={`url(#${uid}case)`} stroke={steel} strokeWidth="1.2"/>
          <rect x="-53" y="-18" width="106" height="35" rx="17.5" fill="#141215" stroke="#09070a" strokeWidth="2"/>
          <text x="-10" y="7.5" fontSize="23" fontWeight="645" letterSpacing="-.9" fill={paper} textAnchor="middle"
            style={{fontVariantNumeric:"tabular-nums"}}>
            {stops<-.005?"−":"+"}{Math.abs(stops).toFixed(2)}
          </text>
          <text x="27" y="6" fontSize="11" fill="#ff985f" fontWeight="750">EV</text>
        </g>
      </g>
      {id==="math" && <DoubleLight t={t}/>}
    </>;
  }

  if (id === "curves" && v.curvePoints) {
    return <BlueCurve points={v.curvePoints} t={t}/>;
  }

  if (id === "mixer") {
    const offsets = [v.hslRedHue, v.hslOrangeHue, v.hslYellowHue, v.hslGreenHue, v.hslAquaHue, v.hslBlueHue, v.hslPurpleHue, v.hslMagentaHue];
    return <g transform={wheel}>
      <Housing uid={uid}/>
      <circle r="159" fill={glass} stroke="none"/>
      <g opacity={ease((1-t)/.135)}>
        {offsets.map((offset,i) => {
          const from = i*45 - 45;
          const to = from + (offset??0)*.785/rad;
          const hue = [23,62,99,149,200,257,300,340][i];
          const span = 19.6*ease((t-i*.012)/.27);
          // Adjacent hues can cross. Alternate the pin tracks so the two
          // glazed heads can pass without covering one another.
          const pop = impact(t*5, shutterRhythm[i%4]*60/96);
          const [x,y] = polar((i%2?86:115)+10*pop,to);
          const tint = `oklch(78% 0.195 ${hue + to - from})`;
          const [px,py] = polar(149,from);
          return <g key={i} opacity={span/19.6}>
            <path d={`M${px} ${py}C${polar(128,from)} ${polar(131,to)} ${x} ${y}`} stroke={tint} strokeWidth="3.2"/>
            <path d={arc(146,from-span,from+span)} stroke={ink} strokeWidth="22"/>
            <path d={arc(146,from-span,from+span)} stroke={`oklch(76% 0.195 ${hue})`} strokeWidth="16"/>
            <path d={arc(150,from-span,from+span)} opacity=".57" stroke="#ffffe7" strokeWidth="2.3"/>
            <path d={arc(140,from-span,from+span)} opacity=".33" stroke="#1c130a" strokeWidth="4"/>
            <Index x={x} y={y} colour={tint} size={9}/>
          </g>;
        })}
      </g>
    </g>;
  }

  if (id === "grade" && v.colorGrading) {
    const {shadows,midtones,highlights,balance} = v.colorGrading;
    return <g transform={wheel}>
      <Housing uid={uid}/>
      <circle r="156" fill={glass} stroke="none"/>
      <g opacity={ease(t/.12)}>
        {[shadows,midtones,highlights].map(({h,s},i) => {
          const note = impact(t*5, shutterRhythm[i+1]*60/96);
          const a = h*360, r = 84+i*31;
          const [x,y] = polar(r,a);
          const tint = `hsl(${a} 97% 70%)`;
          const tip = a+215*trace*s;
          return <g key={i}>
            <circle r={r} stroke="#09080b" opacity=".77" strokeWidth="9"/>
            <circle r={r+5} stroke={steel} opacity=".58" strokeWidth="1"/>
            <circle r={r} stroke={paper} opacity=".49" strokeWidth="2.4" strokeDasharray=".8 9"/>
            <path d={arc(r,a,tip)} stroke={tint} strokeWidth={6+7*s}/>
            <path d={arc(r+2,a,tip)} stroke="#fff" opacity=".72" strokeWidth="1.4"/>
            <Index x={x} y={y} colour={tint} size={10+4*note}/>
          </g>;
        })}
        <path d="M-46 0H46" stroke="#c1baa3" strokeWidth="12"/>
        <path d="M-46 0H46" stroke="#0a090c" strokeWidth="8"/>
        <path d={`M0 0H${46*balance}`} stroke={paper} strokeWidth="3.4"/>
        <Index x={46*balance} y={0} size={7.8}/>
      </g>
    </g>;
  }

  if (id === "monochrome") {
    // The grading rings give way to a silver scale. Its segments
    // close over the hub to let the silhouette stand on its own.
    const p = Math.max(0,Math.min(1,1-(v.saturation??0)/.6));
    const close = ease((t-.45)/.38);
    const enter = ease(t/.26);
    const hub = 1-.88*close;
    return <g transform={wheel} opacity={1-ease((t-.65)/.19)}>
      <g transform={`scale(${hub}) rotate(${8-24*enter+88*close})`}>
        <circle r="144" stroke={steel} strokeWidth="27"/>
        <circle r="144" stroke={ink} strokeWidth="24"/>
        {Array.from({ length:12 }, (_,i) => {
          const grey = 10+7*i;
          const tone = `hsl(${25+i*30} ${100*(1-p)}% ${grey}% )`;
          const face = arc(144,30*i-11,30*i+11);
          return <g key={i}>
            <path d={face} stroke={tone} strokeWidth={6+11*enter}/>
            <path d={arc(149,30*i-10,30*i+10)} stroke={paper} strokeWidth="1.6" opacity=".56"/>
          </g>;
        })}
        <path d={silverScale} strokeWidth="1.3" opacity=".8"/>
        <g transform={`rotate(${-195*p})`}><Index x={0} y={-123} colour={paper} size={7.4}/></g>
      </g>
    </g>;
  }

  if (id === "masks") {
    const mask = v.masks?.[0];
    if (mask?.type !== "radial") return null;
    const g = radialGeometry(mask.params,.8);
    const radius = 1000*g.rx;
    const angle = 95-168*ease(t);
    const [x,y] = polar(radius, angle);
    return <g transform={`translate(${g.cx*800} ${g.cy*1000})`}>
      <circle r={radius} cy="7" stroke="#090709" opacity=".38" strokeWidth="23"/>
      <circle r={radius} stroke={steel} strokeWidth="20" fill={glass}/>
      <circle r={radius} stroke={ink} strokeWidth="17"/>
      <circle r={radius+5.5} stroke={ceramic} strokeWidth="5"/>
      <g transform={`rotate(${angle-45})`} strokeLinecap="butt">
        <circle r={radius+5.5} stroke="#521c15" strokeWidth="4" strokeDasharray="2 3"/>
        <circle r={radius-3} stroke={paper} opacity=".89" strokeWidth="4.5" strokeDasharray="1.2 11"/>
      </g>
      <circle r={radius*(1-g.feather)} strokeWidth="1.4" opacity=".76" strokeDasharray="3 6"/>
      <path d={arc(radius,angle-20,angle+10)} strokeWidth="7" stroke={ceramic}/>
      <Index x={x} y={y} size={10}/>
      <path d="M-18 0H-8M8 0H18M0 -18V-8M0 8V18" strokeWidth="1.8"/>
      <Index x={0} y={0} size={4}/>
    </g>;
  }

  if (id === "range") {
    const colour = v.masks?.[0], light = v.masks?.[1];
    if (colour?.type !== "colorRange" || light?.type !== "luminosity") return null;
    const {targetHue,hueWidth} = colour.params;
    const {target,range} = light.params;
    const y = (l:number) => 137*(1-l);
    const lo = y(target-range), hi = y(Math.min(1,target+range));
    const tint = `oklch(82% 0.135 ${targetHue*360})`;
    const slide = ease((t-.13)/.22);
    const reach = 40+62*slide;
    const meet = ease((t-.5)/.2);
    return <g transform="translate(550 300)">
      <path d={`M0 1H${reach}`} stroke="#181517" strokeWidth="8"/>
      <path d={`M0 0H${reach}`} stroke="#b5a698" strokeWidth="4"/>
      <path d={`M${reach} 0H${reach-(reach-32)*meet}`} stroke={paper} strokeWidth="2"/>
      <g opacity={slide} transform={`translate(${reach} -25)`}>
        <rect x="-18" y="-12" width="36" height="172" rx="18" fill="#221814" opacity=".26" stroke="none"/>
        <rect x="-16" y="-16" width="32" height="169" rx="16" fill={`url(#${uid}case)`} stroke={steel} strokeWidth="1.5"/>
        <path d="M-4 0V137" stroke="#0b090c" strokeWidth="12"/>
        <path d="M-4 0V137" stroke="#615c57" strokeWidth="7"/>
        <path d="M8 0V137" strokeWidth="5" strokeDasharray=".8 6.05" strokeLinecap="butt" opacity=".73"/>
        <path d={`M-4 ${hi}V${lo}`} stroke="#8ef2ff" strokeWidth="7"/>
        <Index x={-4} y={hi} size={7} colour="#8ef2ff"/>
        <Index x={-4} y={lo} size={7}/>
      </g>
      <circle cy="5" r="45" fill="#281811" opacity=".32" stroke="none"/>
      <circle r="44" fill={`url(#${uid}case)`} stroke={steel} strokeWidth="2"/>
      <path d={shortScale} transform={`rotate(${(trace-1)*90}) scale(.865)`} opacity=".8" strokeWidth="1.35"/>
      <circle r="29" stroke="#110f10" strokeWidth="6"/>
      <path d={arc(29,-hueWidth*360*trace,hueWidth*360*trace)} stroke={tint} strokeWidth="5"/>
      <path d={arc(29,180-51*slide,180+51*slide)} stroke="#8ef2ff" strokeWidth="5"/>
      <Index x={0} y={0} colour={tint} size={17+2*impact(5*t,3.46)}/>
      <Glint x={-10} y={-8} energy={.54*impact(5*t,3.46)}/>
    </g>;
  }

  if (id === "brush") {
    const mask = v.masks?.[0];
    if (mask?.type !== "brush") return null;
    const step = ease(t)*(dabs.length-1);
    const index = Math.floor(step);
    const last = dabs[index];
    if (!last) return null;
    // The pen leaves the paper just ahead of the last soft edge. Its ivory
    // other end touches down exactly when the erasing dabs start.
    const from = Math.max(0,liftOff-8);
    const inAir = step>=from && step<liftOff;
    const point = dabs[inAir ? from : index].points[0];
    const next = dabs[inAir ? liftOff : Math.min(index+1,dabs.length-1)].points[0];
    const toss = ease((step-from)/(liftOff-from));
    const mix = inAir ? toss : step-index;
    const lift = Math.sin(Math.PI*toss);
    const x = point.x+(next.x-point.x)*mix;
    const y = point.y+(next.y-point.y)*mix;
    const pressure = (point.pressure??1)+((next.pressure??1)-(point.pressure??1))*mix;
    const r = 80 * last.size * pressure;
    const grip = last.mode === "erase" ? paper : orange;
    const tilt = -18+48*x+5*Math.sin(step*.13)-18*toss;
    const landing = impact(5*t,3.61);
    const raise = 1-ease((t-.89)/.11);
    return <g transform={`translate(${x*800+103*lift} ${y*1000-75*lift-(1-raise)*58})`}>
      <g opacity={raise*(1-ease((step-from+.6)/.9)+ease((step-liftOff+.25)/.45))}>
        <circle r={r} opacity=".65" stroke={ink} strokeWidth="3.6"/>
        <circle r={r} stroke={grip} strokeWidth="1.8"/>
        <circle r={r*(1-last.feather)} opacity=".88" strokeDasharray="1 5"/>
        <path d={arc(r, 170-42*pressure,170+42*pressure)} stroke={grip} strokeWidth="4"/>
        {landing>0&&<circle r={r*(1.5-.49*landing)} opacity={landing} stroke={paper} strokeWidth="2"/>}
      </g>
      <g transform={`rotate(${tilt}) translate(0 -68) rotate(${-180*toss}) scale(${1+.12*lift}) translate(0 68)`} stroke="none">
        <path d="M-7 -5L-6 -126Q7 -154 26 -131L10 -4Q-1 5-7-5" fill="#0e0810" opacity={.25*(1-lift)} transform="translate(2 3)"/>
        <path d="M-14-60V-123a14 14 0 0 1 28 0V-60Z" fill={ceramic}/>
        <path d="M-13-120V-124a13 13 0 0 1 26 0V-120Z" fill={paper}/>
        <path d="M-14-120H14" stroke="#292120" strokeWidth="3"/>
        <path d="M-9-68V-116" opacity=".59" stroke="#fff8e2" strokeWidth="3"/>
        <path d="M10-63V-117" opacity=".24" stroke="#6e2310" strokeWidth="5"/>
        <path d="M-14-91H14V-62H-14Z" fill={steel}/>
        <path d="M0-89V-63" stroke="#140e11" strokeWidth="28" strokeDasharray="1.4 2.1" opacity=".74" strokeLinecap="butt"/>
        <path d="M-14-63H14V-38L7 -11H-7L-14-38Z" fill={`url(#${uid}case)`} stroke="#161215"/>
        <path d="M-14-62H14M-13-40H13" stroke={steel} strokeWidth="2"/>
        <path d="M-10-58V-43L-5-17" stroke="#fff" opacity=".36" strokeWidth="2"/>
        <path d="M-6-14H6L1 0H-1Z" fill={orange}/>
        <path d="M-5-51H5M0-56V-46" stroke={orange} strokeWidth="2.5"/>
        <path d="M-4-106H4" stroke={ink} strokeWidth="2.6"/>
      </g>
      <circle r="3.6" fill={grip} opacity={1-lift} strokeWidth="1.2"/>
    </g>;
  }

  if (id === "detail") {
    const focus = 1/(v.crop?.width??1);
    const aperture = 15*(1-ease(t/.32))+14*ease((t-.82)/.18);
    return <g transform="translate(488 440) rotate(-2)">
      <defs><clipPath id={uid+"-inspect"}>
        <rect x={108*focus*(t-.5)} y={-12*focus-11} width={120*focus*(1-t)} height={24*focus+22} rx="3"/>
      </clipPath></defs>
      <g clipPath={"url(#"+uid+"-inspect)"} transform="rotate(2)">
        <image href="/demo.jpg" x={-488*focus} y={-440*focus} width={800*focus} height={1000*focus}/>
      </g>
      {[-1,1].flatMap(x => [-1,1].map(y => <g key={x+","+y}
        transform={`translate(${x*(54*focus+20+aperture)} ${y*(12*focus+24+aperture)}) scale(${x} ${y})`}>
        <path d="M-24 0H-6Q0 0 0-6V-18" stroke={ink} opacity=".72" strokeWidth="6"/>
        <path d="M-24 0H-6Q0 0 0-6V-18" strokeWidth="3.4"/>
      </g>))}
      <g transform={`translate(${108*focus*(t-.5)} 0)`}>
        <path d={`M0 ${-12*focus-11}v${24*focus+22}`} stroke={orange} strokeWidth="2.1"/>
        <Index x={0} y={-12*focus-20}/>
        <Index x={0} y={12*focus+20}/>
      </g>
    </g>;
  }

  if (id === "optics") {
    const x = 800*(v.godLightX??.5), y = 1000*(1-(v.godLightY??.5));
    return <g transform={`translate(${x} ${y})`}>
      <ellipse rx={610*(v.anamorphicStreaks??0)} ry="6" fill={heat} stroke="none"/>
      <circle r="64" fill={heat} stroke="none"/>
      <path d={shortScale} strokeWidth="1.3" transform={`rotate(${t*90})`}/>
      <circle r="54" stroke={steel} strokeWidth="2.3"/>
      <circle r="26" strokeWidth="1.5" strokeDasharray="1 5"/>
      <Glint x={0} y={0} energy={1+.5*Math.sin(7*t)}/>
      {[-1,1].map(side=><g key={side} transform={`rotate(${90+t*120+side*90})`}>
        <path d={arc(54,-20,20)} stroke={orange} strokeWidth="5.2"/>
        <Index x={0} y={-54} size={5}/>
      </g>)}
    </g>;
  }

  if (id === "halo" || id === "glow") return <BadgeStudy warm={id==="halo"} uid={uid} t={t}/>;
  return null;
}

const shots = new Set(["develop","math","curves","mixer","grade","monochrome","range","masks","brush","detail","optics","halo","glow"]);

export function Optics(props: Frame) {
  const uid = "optics"+useId().replace(/[^a-zA-Z0-9]/g,"");
  const {id,t} = props;
  if (!shots.has(id)) return null;
  // Keep the housing between dial shots and carry the last lamp directly
  // to the lift point. Narrow masks release the stylus after its last dab.
  const arrive = id==="grade"||id==="math"||id==="curves" ? 1 : ease(t/.15);
  const leave = id==="mixer"||id==="develop"||id==="math" ? 1 : ease((1-t)/(id==="brush"?.08:.17));
  const opacity = arrive*leave;
  return <svg aria-hidden="true" viewBox="0 0 800 1000" width="100%" height="100%"
    fill="none" stroke={paper} strokeLinecap="round" strokeLinejoin="round"
    style={{position:"absolute",inset:0,zIndex:2,pointerEvents:"none",opacity}}>
    <Surfaces uid={uid}/>
    <Marks {...props} uid={uid}/>
  </svg>;
}
