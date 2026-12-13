import type { CSSProperties } from "react";
import { ramp } from "./camera";

// Instruments live in the negative's coordinate space. They inherit the lens
// position and perspective even while their internal mechanisms are moving.
function Loupe({phase}:{phase:number}){
  // Place the badge under the optical centre throughout the focus pull.
  const magnification=4.28+1.06*phase;
  const offset=(point:number)=>(point*magnification-.5)/(magnification-1)*100+"%";
  return <div className="fl-loupe" style={{
    width:(21+6*phase)+"%", rotate:(phase*33-24)+"deg"
  }}>
    <div className="fl-glass" style={{
      rotate:(24-phase*33)+"deg",backgroundPosition:offset(.61)+" "+offset(.44),backgroundSize:magnification*100+"% auto"
    }}/>
    <svg viewBox="-100 -100 200 200">
      <defs>
        <path id="fl-rim" d="M-83 0a83 83 0 1 1 166 0a83 83 0 1 1-166 0"/>
      </defs>
      <g stroke="#211618" fill="none">
        {Array.from({length:80},(_,i)=><path key={i} transform={"rotate("+4.5*i+")"} d={i%5?"M0-89v2":"M0-89v6"} strokeWidth={i%5?.46:1.12}/>)}
      </g>
      <path d="M0-75l-3-5h6z" fill="#ffe4ac"/>
      <path d="M-33 79Q0 92 33 79" stroke="#ee4920" strokeWidth="11" fill="none"/>
      <text fill="#351A12" textAnchor="middle" fontSize="6.1" letterSpacing="1.4" fontWeight="800"><textPath href="#fl-rim" startOffset="75%">SILVERGRAIN</textPath></text>
      <path fill="none" stroke="#fff9e8" d="M-28 -12v-9h11M17-21h11v9M28 12v9H17M-17 21H-28v-9" strokeWidth=".88"/>
      <path d="M-57-17Q-36-65 12-67Q-45-51-57-17" fill="#f5f6ff" opacity=".52"/>
    </svg>
  </div>;
}

function FrameGate({angle,phase}:{angle:number;phase:number}){
  const x=21+phase*30, y=27+phase*34;
  const locked=Math.abs(angle)<.2;
  return <svg className="fl-gate" viewBox="0 0 800 1000">
    <g transform={"translate("+x+" "+y+") scale("+((800-2*x)/800)+" "+((1000-2*y)/1000)+")"}>
        <path d="M0 0H800V1000H0Z" fill="none" stroke="#fff7eb" strokeWidth="3"/>
        <path d="M267 0v1000 M533 0v1000 M0 333H800 M0 667H800" stroke="#fffdfa99" strokeWidth="1.5"/>
        <path d="M0 500H800" stroke="#ffb652" strokeWidth="2" strokeDasharray="10 6"/>
      {[[0,0],[800,0],[0,1000],[800,1000]].map(([a,b],i)=><g key={i} transform={"translate("+a+" "+b+") scale("+(a?-1:1)+" "+(b?-1:1)+")"}>
        <path d="M0 88V0H88" stroke="#35241af0" strokeWidth="21" fill="none" strokeLinejoin="round"/>
        <path d="M0 87V0H87" stroke="#ff5728" strokeWidth="15" fill="none" strokeLinejoin="round"/>
        <path d="M-5 87V-5H87" stroke="#ffb068" strokeWidth="2" fill="none"/>
        <circle r="4" fill="#2f211e"/>
      </g>)}
    </g>
    <g transform="translate(400 186)">
      <rect x="-132" y="-29" rx="29" width="264" height="58" fill="#161516" stroke="#e0d7c5" strokeWidth="2"/>
      <rect x="-112" y="-12" rx="12" width="133" height="24" fill={locked?"#b9ef94":"#f9cb59"}/>
      <circle r="11" cy="0" cx={-45+angle*4.5} fill="#fff9da" stroke="#3e2619" strokeWidth="2"/>
      <path d="M-61-14V14M-29-14V14" stroke="#523620" strokeWidth="2"/>
      <text x="110" y="10" fill="#fff4e1" textAnchor="end" fontSize="29" fontWeight="630">{angle.toFixed(1)}°</text>
    </g>
  </svg>;
}

// The eight corners of the same two-point cube used for this shot.
// Each axis carries one primary. The articulated frame folds out of the
// swatch strip before the cyan point returns to the centre of the lens.
function ColourCube({t}:{t:number}){
  const open=ramp(t,.08,.33)*(1-ramp(t,.74,.97));
  const angle=.48+1.43*ramp(t,.12,.95);
  const a=Math.cos(angle), b=Math.sin(angle);
  const colors=["#0b122f","#f53515","#00a377","#ffb833","#001ecc","#e054bf","#1ed6ef","#ffe6b0"];
  const points=colors.map((color,i)=>{
    const x=(i&1)?1:-1,y=(i&2)?-1:1,z=(i&4)?1:-1;
    const d=x*b+z*a;
    const r=166/(1-d*.083);
    return {color,i,x:400+((i-3.5)*88)*(1-open)+(a*x-z*b)*r*open,
      y:465+(y*.89-d*.46)*r*open,z:d,scale:(1+.12*d*open)};
  });
  const line=(i:number,j:number)=>"M"+points[i].x+" "+points[i].y+"L"+points[j].x+" "+points[j].y;
  return <svg className="fl-gate" viewBox="0 0 800 1000">
    <defs>
      <radialGradient id="lut-glass" cx=".34" cy=".15" r=".94">
        <stop stopColor="#fff" stopOpacity=".45"/><stop offset=".63" stopColor="#fff" stopOpacity="0"/>
        <stop offset="1" stopColor="#090814" stopOpacity=".6"/>
      </radialGradient>
    </defs>
    <g opacity={open}>
      {points.map(({i})=>[1,2,4].map(k=>(i&k)?null:
        <g key={i*10+k}><path d={line(i,i+k)} stroke="#191211" strokeWidth="11"/>
          <path d={line(i,i+k)} stroke={k===1?"#ff682d":"#ffe6bc"} strokeWidth="4"/>
        </g>))}
    </g>
    {[...points].sort((a,b)=>a.z-b.z).map(({x,y,scale,color,i})=>
      <g key={i} transform={"translate("+x+" "+y+") scale("+scale+")"}>
        <circle r="42" cy="6" fill="#1b1019"/>
        <circle r="40" fill="#1a181b" stroke="#ffd6a2" strokeWidth="2"/>
        <circle r="33" fill={color}/>
        <circle r="33" fill="url(#lut-glass)"/>
        <path d="M-24-8Q-20-23-4-24" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".83"/>
      </g>)}
  </svg>;
}

function GradeRail({t}:{t:number}){
  const phase=ramp(t,.25,.73);
  const wind=Math.sin(Math.PI*phase);
  return <div className="fl-rail">
    <div className="fl-track"><i style={{transform:"translate3d("+ramp(t,.07,.91)*2100+"%,0,0)"}}/></div>
    {["Lift","Curve","Grade"].map((s,i)=>{
      const sign=1-i;
      const lock=Math.sin(Math.PI*ramp(t,.71+i*.029,.8+i*.029));
      return <span key={s} style={{
        transform:"translate3d("+(sign*104*phase)+"%,"+(sign*126*wind+4*lock)+"%,0) rotate("+(-9*wind*sign)+"deg)"
      }}><svg viewBox="0 0 40 40" aria-hidden>
        <circle fill="#1b1818" cx="20" cy="20" r="19"/>
        <circle fill={["#ff6929","#6bb7ff","#87e2bc"][i]} cx="20" cy="20" r="15"/>
        <path d={["M12 24L20 16 28 24","M11 27C24 27 15 13 29 13","M20 10V30M10 20H30"][i]} strokeWidth="3.5" stroke="#1d181a" fill="none" strokeLinecap="round"/>
      </svg>{s}</span>
    })}
  </div>;
}

function FilmLoop({p}:{p:number}){
  const spin=360*p;
  return <svg className="fl-gate" viewBox="0 0 800 1000">
    <defs>
      <linearGradient id="fl-loop-light" x2=".55" y2="1">
        <stop stopColor="#ffbc78"/><stop offset=".44" stopColor="#ff5826"/><stop offset="1" stopColor="#a72105"/>
      </linearGradient>
    </defs>
    <g transform="translate(488 660)">
      <circle r="161" cy="6" fill="none" stroke="#201117" strokeWidth="61"/>
      <circle r="161" fill="none" stroke="url(#fl-loop-light)" strokeWidth="55"/>
      <g transform={"rotate("+spin+")"}>
        {Array.from({length:20},(_,i)=><g key={i} transform={"rotate("+(18*i)+")"}>
          <rect x="-20" y="-177" width="40" height="32" rx="2.6" fill="#150f12"/>
          <path d={"M-18 -161 q9 "+(-19*Math.sin(i*.93))+" 18 0 t18 0"} fill="none" stroke="#fff0d3" strokeWidth="2.5"/>
          <path d="M-14-182h6M-3-182h6M8-182h6 M-12-140h6M-2-140h6M8-140h6" strokeWidth="3.6" stroke="#311717"/>
        </g>)}
      </g>
      <circle r="129" fill="none" stroke="#f6c09c" strokeWidth="2"/>
      <circle r="125" transform="rotate(-90)" fill="none" stroke="#ff5521" strokeWidth="5" pathLength="1" strokeDasharray={p+" 1"}/>
      <rect x="-26" y="-188" width="52" height="55" rx="6" fill="none" stroke="#fff1db" strokeWidth="4"/>
      <path d="M-11-205H11L0-190Z" fill="#fff1db"/>
    </g>
  </svg>;
}

function Slide({phase}:{phase:number}){
  return <div className="fl-split" style={{left:4+92*phase+"%"}}>
    <svg viewBox="-58 -58 116 116">
      <circle cy="5" r="53" fill="#1a0c0a"/>
      <circle r="52" fill="#fff1d4" stroke="#2d1b17" strokeWidth="2"/>
      <circle r="47" fill="#201820" stroke="#572009" strokeDasharray="1.3 2.2" strokeWidth="4"/>
      <circle cy="2" r="40" fill="#932808"/>
      <circle cy="-2" r="39" fill="#ff5a24" stroke="#ff9961" strokeWidth="1.5"/>
      <path d="M-13-13l-11 11 11 11m26-22 11 11-11 11" stroke="#281c18" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <path d="M0 -19V15" stroke="#fff6db" strokeWidth="3" strokeLinecap="round"/>
    </svg>
  </div>;
}


export function Bench({id,t,angle}:{id:string;t:number;angle:number}){
  const p=ramp(t,0,1);
  const show=ramp(t,0,.13)*(1-ramp(t,.84,1));
  const props={opacity:show,"--index":p} as CSSProperties;
  switch(id){
    case "workspace":return <div className="fl-field" style={props}><Loupe phase={p}/></div>;
    case "geometry":return <div className="fl-field" style={props}><FrameGate angle={angle} phase={p}/></div>;
    case "split":return <div className="fl-field" style={props}><Slide phase={p}/></div>;
    case "layout":return <div className="fl-field" style={props}><GradeRail t={t}/></div>;
    case "lut":return <div className="fl-field" style={props}><ColourCube t={t}/></div>;
    case "raw":return <div className="fl-field" style={props}>
      <div className="fl-sensor" style={{left:(100*p)+"%"}}/>
      <div className="fl-scan" style={{left:(100*p)+"%"}}><i/><i/></div>
    </div>;
    case "video":return <div className="fl-field" style={props}><FilmLoop p={p}/></div>;
    case "proofs":case "history":case "batch":
      return <div className="fl-proof" style={{...props,opacity:id==="history"?1-ramp(t,.1,.34):1}}>
        <svg viewBox="0 0 800 1000">
          <path fillRule="evenodd" d="M-18-18H818V1066H-18Z M0 0V1000H800V0Z" fill="#fff7e6"/>
          <text y="1042" fontWeight="680" fontSize="29" fill="#231c1a">Firebird</text>
          <path d="M645 1031H797" stroke="#342922" strokeWidth="4"/>
          {[0,1,2,3,4].map(i=><circle key={i} cx={645+i*37} cy="1031" r={i===Math.min(4,Math.floor(5*t))?13:7} stroke="#fff7e6" strokeWidth="4" fill={i===Math.min(4,Math.floor(5*t))?"#f64814":"#322725"}/>)}
          {id==="history"&&<path d="M682 936Q749 915 780 933C825 963 721 1011 687 977S743 925 789 925" stroke="#ff6127" fill="none" strokeWidth="7" pathLength="1" strokeDasharray={ramp(t,.01,.16)+" 2"}/>}
        </svg>
      </div>;
    default:return null;
  }
}
