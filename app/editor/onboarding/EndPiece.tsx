import { memo } from "react";
import { ramp } from "./camera";
import mark from "../../components/brand/edgeprint.json";

const rim="#db4016", ink="#241918";

// Compound paths keep the full paper grain and engravings without mounting
// hundreds of individual SVG elements at the instant the paper flips.
const fibres=["",""];
for(let i=0;i<320;i++){
  fibres[i%3?0:1]+="M"+((i*71.27)%173).toFixed(1)+" "+((i*137.12)%157).toFixed(1)+"l"+(1+i%3)+" -1";
}
const graduations=["",""];
for(let n=0;n<144;n++){
  if(Math.abs(n%72-36)>16)continue;
  const angle=n*Math.PI/72, heavy=n%6===0;
  const point=(r:number)=>(Math.sin(angle)*r).toFixed(1)+" "+(Math.cos(angle)*r).toFixed(1);
  graduations[heavy?1:0]+="M"+point(heavy?238:245)+"L"+point(heavy?279:271);
}

const Paper=memo(function Paper(){
  return <>
    <defs>
      <pattern id="paper-fleck" patternUnits="userSpaceOnUse" width="173" height="157">
        <path d={fibres[0]} stroke="#673813" strokeWidth="1.2" opacity=".11"/>
        <path d={fibres[1]} stroke="#fff" strokeWidth="1.4" opacity=".69"/>
      </pattern>
      <radialGradient id="fl-paper" cx=".23" cy=".16" r="1.02">
        <stop stopColor="#fff9e8"/><stop offset=".69" stopColor="#f8ecd4"/><stop offset="1" stopColor="#e3d2b3"/>
      </radialGradient>
      <path id="fl-over" d="M-244 0A244 244 0 0 1 244 0"/>
      <path id="fl-under" d="M-268 0A268 268 0 0 0 268 0"/>
    </defs>
    <path fill="url(#fl-paper)" d="M0 0H800V1000H0Z"/>
    <path d="M2 996V3H798" stroke="#fffaf2" fill="none" strokeWidth="5"/>
    <path d="M798 4V998H3" stroke="#ceb899" fill="none" strokeWidth="4"/>
    <g fontSize="42" fontWeight="590" letterSpacing="-1.6" textAnchor="middle" fill={ink}>
      <text x="400" y="838">Every edit runs on your device.</text>
      <text x="400" y="889">Just light, colour and maths.</text>
    </g>
  </>;
});

const Impression=memo(function Impression(){
  return <>
    <g fill="none" stroke={rim}>
      <circle r="302" strokeWidth="6"/>
      <circle r="289" strokeWidth="2.4"/>
      <circle r="224" strokeWidth="3.4"/>
      <path d={graduations[0]} strokeWidth="3.1"/>
      <path d={graduations[1]} strokeWidth="6"/>
    </g>
    <g fontSize="34" letterSpacing="6" fontWeight="740" fill={rim}>
      <text><textPath startOffset="50%" href="#fl-over">SILVERGRAIN</textPath></text>
      <text><textPath startOffset="50%" href="#fl-under">FIRST LIGHT</textPath></text>
    </g>
    <path transform="translate(-51 -158) scale(1.02)" fillRule="evenodd" d={mark.mark}/>
    <text y="65" fontSize="143" letterSpacing="-8" fontWeight="530"
      style={{fontFamily:"var(--font-brand-serif), Georgia, serif"}}>No AI</text>
  </>;
});

// The die lands on the two contacts in the score. The top index finds
// its stop, then the face winks once, echoing the ASCII print and Noice!
export function EndPiece({t}:{t:number}){
  const touch=ramp(t,.167,.238);
  const after=Math.max(0,t-.238);
  const settle=Math.exp(-31*after)*Math.sin(67*after);
  const index=ramp(t,.23,.35);
  const smile=ramp(t,.298,.429);
  const wink=ramp(t,.46,.498)*(1-ramp(t,.535,.584));
  const light=ramp(t,.32,.68);
  return <svg className="fl-reverse" viewBox="0 0 800 1000" role="img"
    aria-label="No AI. Every edit runs on your device, from the first adjustment to the final print.">
    <Paper/>
    <g fill={ink} transform="translate(400 423)" textAnchor="middle">
      <g transform={`rotate(${-8+21*(1-touch)+3*settle}) scale(${1+.45*(1-touch)-.075*settle})`} opacity={ramp(t,.158,.23)}>
        <Impression/>
        <path fill={rim} d="M-24 -212H24L0 -178Z" transform={`rotate(${(1-index)*-78+4*settle})`}/>
        <g fill={rim} opacity={ramp(t,.283,.34)}>
          <ellipse cx="-52" cy="105" rx="8" ry="11"/>
          <ellipse cx="52" cy="105" rx="8" ry={11*(1-wink)} opacity={1-wink}/>
          <path d="M37 107q15-18 30 0" fill="none" stroke={rim} strokeWidth="8" strokeLinecap="round" opacity={wink}/>
          <path d="M-79 130Q0 205 79 130" fill="none" stroke={rim} strokeWidth="10" strokeLinecap="round"
            pathLength="1" strokeDasharray={smile+" 2"}/>
        </g>
      </g>
      {touch>0&&after<.19&&Array.from({length:18},(_,i)=>{
        const p=ramp(after,0,.13+.025*(i%3));
        return <path key={i} transform={`rotate(${i*20+7}) translate(0 ${-314-65*p})`} d="M0 0v-14" strokeLinecap="round"
          stroke={i%2?rim:ink} strokeWidth="6" opacity={touch*(1-p)}/>;
      })}
    </g>
    <path fill="url(#paper-fleck)" d="M0 0H800V1000H0Z"/>
    <path d="M0 0H65L515 1000H450Z" transform={`translate(${-530+1390*light})`} fill="#fff" opacity=".1"/>
  </svg>;
}
