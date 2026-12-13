import { useEffect, useRef } from "react";
import { sampleMonotoneCurve } from "../../utils/spline";
import type { CurvePoints } from "../../types/editor";

// In the 4:5 negative this point falls on the painted arch above the tyre.
export const paintSample={x:.706,y:.442};

export function PaintMarker() {
  return <span className="sg-target" aria-hidden
    style={{left:paintSample.x*100+"%",top:paintSample.y*100+"%"}}>
    <span>Blue shadows</span>
  </span>;
}

// The graph uses the editor's own interpolator. Under it, plot the input
// distribution of the Firebird's blue channel after the master curve.
export function CurveStudy({curves}:{curves:CurvePoints}){
  const pin=useRef<SVGGElement>(null);
  const plot=useRef<SVGPathElement>(null);
  useEffect(()=>{
    const target=plot.current;
    const src=target?.closest(".op")?.querySelector<HTMLImageElement>(".op-photo [data-preview] img");
    if(!target||!src)return;
    function paint(){
      if(!src?.naturalWidth||!target)return;
      const canvas=document.createElement("canvas");
      canvas.width=240;canvas.height=300;
      const ctx=canvas.getContext("2d");
      if(!ctx)return;
      ctx.drawImage(src,0,0,240,300);
      const data=ctx.getImageData(0,0,240,300).data;
      const master=sampleMonotoneCurve(curves.master);
      const blue=sampleMonotoneCurve(curves.blue);
      const index=Math.floor(paintSample.y*300)*240+Math.floor(paintSample.x*240);
      const input=master[data[4*index+2]];
      const output=blue[Math.round(input*255)];
      pin.current?.setAttribute("transform",`translate(${input*320} ${(1-output)*112})`);
      const bins=new Uint32Array(80);
      for(let i=2;i<data.length;i+=4) bins[Math.min(79,Math.floor(master[data[i]]*80))]++;
      const max=Math.max(...bins);
      const line=Array.from(bins,(n,i)=>"L"+(2+i*4)+" "+(112-86*Math.sqrt(n/max)));
      target.setAttribute("d","M0 112"+line.join("")+"L320 112Z");
    }
    if(src.complete)paint();
    else src.addEventListener("load",paint);
    return ()=>src.removeEventListener("load",paint);
  },[curves]);
  const channels=[curves.red,curves.green,curves.master,curves.blue];
  const ticks=Array.from({length:41},(_,i)=><path key={i} d={"M"+(8*i)+" 117v"+(i%5?3:6)}/>);
  return <div className="sg-plot">
    <svg viewBox="-10 -10 340 140" role="img" aria-label="Tone curve over the Firebird blue channel histogram. The ring marks the dark paint above the wheel.">
      <path ref={plot} fill="#94adf84d"/>
      <path d="M0 112H320M0 56H320M0 0H320M0 112V0M80 112V0M160 112V0M240 112V0M320 112V0" stroke="#ffffff2d" strokeWidth=".75"/>
      <g stroke="#dcdcd7a1" strokeWidth=".8">{ticks}</g>
      {channels.map((channel,i)=>{
        const points=sampleMonotoneCurve(channel,161);
        const color=["#ff7567","#95d298","#fff7df","#88b8ff"][i];
        return <g key={i} stroke={color}>
          <polyline fill="none" strokeWidth={i===3?2.8:1.15} points={Array.from(points,(n,k)=>k*2+","+(112-112*n)).join(" ")}/>
          {channel.map(({x,y},j)=><circle key={j} fill={color} cx={x*320} cy={112-112*y} r={i===3?2.6:1.7}/>)}
        </g>;
      })}
      <g ref={pin}>
        <circle r="7.5" fill="#12172a" stroke="#fff6d9" strokeWidth="1.25"/>
        <circle r="4.4" fill="#88b8ff"/>
      </g>
    </svg>
    <div><span>Shadows</span><b>Blue channel</b><span>Highlights</span></div>
  </div>;
}
