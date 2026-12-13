import { useEffect, useRef, type CSSProperties } from "react";
import { SilvergrainMark } from "../../components/brand/SilvergrainMark";
import { ramp } from "./camera";
import "./studies.css";
import { w,h,width,height,drawRelief } from "./relief";

const keylines = Array.from({length: 45}, (_,i) =>
  <path key={i} d={`M${12 + 4*i} 130v${i%5 ? -2 : -5}`} />);

// The graphic folds from a family of tonal responses into a single S as
// the recipe is closed. The white traveller sits on the centre curve.
function CurvePlate({phase,fan}:{phase:number; fan:number}) {
  const t = ramp(phase, .04, .94);
  const u = 1-t;
  const x = 12 + 176 * (1.35*u*u*t + 1.65*u*t*t + t*t*t);
  const y = 119 - 105 * (3*u*t*t + t*t*t);
  return <svg className="fl-response" viewBox="0 0 200 140" fill="none">
    <path d="M12 14H188V119H12ZM56 14V119M100 14V119M144 14V119M12 40H188M12 67H188M12 93H188"
      stroke="#ffedd9" strokeOpacity=".17" strokeWidth=".7"/>
    <g stroke="#fff4e6" strokeWidth=".84" opacity=".68">{keylines}</g>
    {Array.from({length:13},(_,i)=>{
      const gap=(i-6)*(.35+.65*fan);
      const colour=i<6?"#90c3ee":i===6?"#fffbea":"#ff6333";
      return <path key={i} stroke={colour} strokeWidth={i===6?2.5:1.55} opacity={i===6?1:.78}
        d={`M12 119 C${91.2+gap*12} ${119+gap*1.8} ${108.8+gap*12} ${14+gap*1.8} 188 14`}/>;
    })}
    <g transform={`translate(${x} ${y})`}>
      <circle cy="1.8" r="6.8" fill="#0a0b0e" opacity=".72"/>
      <circle r="6.1" fill="#fff6e6"/><circle r="3.3" fill="#f74b16"/>
      <circle cx="-1" cy="-1.2" r="1.3" fill="#ffc7a7"/>
    </g>
  </svg>;
}

const recipe = ["Settings","Grade","LUT"] as const;
const archive = ["Original","Masks","History"] as const;
function TabDetail({label}:{label:typeof archive[number] | typeof recipe[number]}) {
  if(label==="Original")return <div className="fl-original"/>;
  if(label==="Grade"|| label==="LUT")return <div className="fl-chips">
    {(label==="Grade"?["#365b67","#579293","#cbad80","#fff0ba"]:["#282635","#765545","#c06b4c","#fbbe78"]).map(c=>
      <b key={c} style={{backgroundColor:c}}/>)}
  </div>;
  return <svg viewBox="0 0 72 20" fill="none" stroke="currentColor" strokeWidth="2">
    {label==="Masks"?<g>
      <circle cx="34" cy="10" r="8" fill="#feb889" stroke="none"/>
      <circle cx="23" cy="10" r="8" strokeDasharray="3 2"/>
      <circle cx="45" cy="10" r="8" strokeDasharray="3 2"/>
    </g>:label==="History"?<g>
      <path d="M6 10H64"/>{[8,26,44,62].map(i=><circle key={i} cx={i} cy="10" r="4" fill={i===62?"#fb5924":"#fff0cf"}/>)}
    </g>:<g>
      {[5,15].map((y,i)=><g key={y}><path d={`M0 ${y}h68`}/><circle cx={i?26:51} cy={y} r="4" fill="#ff672f"/></g>)}
    </g>}
  </svg>;
}

// Camera time drives each leaf, so a seek, a pause and normal playback
// always show the same relationship between the sleeve and its contents.
export function Packet({project,phase}:{project:boolean;phase:number}){
  const time=Math.acos(1-2*phase)/Math.PI;
  const pull=(lag:number)=>ramp(time,.022+lag,.29+lag)*(1-ramp(time,.68-lag,.925-lag));
  const fan=pull(0);
  const bind=ramp(time,.57,.92);
  const feed=ramp(time,.22,.66);
  const lift=ramp(time,.032,.35)*(1-ramp(time,.68,.935));
  const vars={"--fan":fan,"--glint":(-130+260*ramp(phase,.08,.9))+"%"} as CSSProperties;
  return <div className="op-packet fl-folio" data-project={project||undefined} style={vars} aria-hidden>
    {(project?archive:recipe).map((label,i)=>{
      const amount=pull(i*.034);
      return <section key={label} className="fl-leaf" style={{
        transform:`translate(${(i-1)*amount*6-2}%,${(i-3)*1.5+(i*10.3-15.5)*amount}%) rotate(${(i-2)*(1.3+amount*2.6)}deg)`
      }}>
        <div className="fl-tab">{label}<TabDetail label={label}/></div>
      </section>;
    })}
    <section className="fl-shell">
      <div className="fl-head">
        <SilvergrainMark size={56}/>
        {project?"Project":"Recipe"}
        <div className="fl-bolt"/>
      </div>
      <div className="fl-glass">
        {project?<div className="fl-original-window">
          <i style={{transform:"translateX("+(-100*(1-feed))+"%)"}}/>
        </div>:<CurvePlate phase={phase} fan={fan}/>}
      </div>
      <div className="fl-extension">{project?".silvergrain":".slvr"}</div>
    </section>
    {project?<div className="fl-spine">
      {[0,1,2].map(i=>{
        const lock=ramp(bind,.18*i,.55+.18*i);
        return <i key={i} style={{transform:"translateX("+(-58*(1-lock))+"%)",opacity:ramp(time,.11,.25)}}>
          <b style={{transform:"scaleX("+(.5+lock*.5)+")"}}/>
        </i>
      })}
    </div>:<div className="fl-inklift" style={{opacity:lift, transform:"translate("+(-22*lift)+"%,"+(-15*lift)+"%) rotate("+(-14*lift)+"deg)"}}>
      {["#ff7238","#ffd87a","#f9eccb","#74c1b0","#426474","#303341"].map((color,i)=>
        <b key={color} style={{background:color,transform:"scaleX("+ramp(lift,.08*i,.54+.08*i)+")"}}/>)}
    </div>}
  </div>;
}

// Move the 11,520 columns off the animation thread. Reuse one transferred
// RGBA buffer and retain just the latest request when the camera gets ahead.
export function PixelRelief({progress}:{progress:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const send=useRef<((t:number)=>void)|null>(null);
  const t=Math.acos(1-2*progress)/Math.PI;
  useEffect(()=>{
    const el=canvas.current;
    const g=el?.getContext("2d",{willReadFrequently:true});
    const image=el?.parentElement?.querySelector<HTMLImageElement>("[data-preview] img");
    if(!g||!image||!el)return;
    let worker:Worker|undefined;
    let target=0;
    let draw:((t:number)=>void)|undefined;
    send.current=value=>{
      target=el.closest(".op[data-travel]")?value:Math.min(value,.75);
      draw?.(target);
    };
    function display(frame:ImageData,position:number){
      if(!g||!image)return;
      g.putImageData(frame,0,0);
      if(position>.915){
        g.globalAlpha=ramp(position,.915,1);
        g.drawImage(image,0,0,width,height);
        g.globalAlpha=1;
      }
    }
    function prepare(){
      if(!g||!image?.naturalWidth)return;
      g.drawImage(image,0,0,w,h);
      const pixels=g.getImageData(0,0,w,h).data;
      function inline(){
        worker?.terminate();
        worker=undefined;
        const frame=new ImageData(width,height);
        const heights=new Float32Array(w*h);
        draw=position=>{
          drawRelief(frame,pixels,heights,position);
          display(frame,position);
        };
        draw(target);
      }
      try{
        worker=new Worker(new URL("./relief.worker.ts",import.meta.url),{type:"module"});
        worker.onerror=event=>{event.preventDefault();inline();};
        let frame:ImageData|undefined=new ImageData(width,height);
        worker.onmessage=({data}:{data:{position:number;frame:ImageData}})=>{
          if(!worker)return;
          frame=data.frame;
          display(frame,data.position);
          if(target!==data.position)draw?.(target);
        };
        worker.postMessage({pixels});
        draw=position=>{
          if(!worker||!frame)return;
          worker.postMessage({frame,position},[frame.data.buffer]);
          frame=undefined;
        };
        draw(target);
      }catch{inline();}
    }
    if(image.complete)prepare();
    else image.addEventListener("load",prepare);
    return ()=>{
      image.removeEventListener("load",prepare);
      worker?.terminate();
      worker=undefined;
      send.current=null;
    };
  },[]);
  useEffect(()=>{send.current?.(t);},[t]);
  return <canvas className="op-relief" ref={canvas} width={width} height={height}
    style={{opacity:ramp(t,0,.15)}} aria-hidden/>;
}

// Print study for builds without the Photography shader set. Precompute the
// stain and fibre fields once, then fade them with the same distress control.
export function Paper({strength}:{strength:number}){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const g=canvas.current?.getContext("2d");
    if(!g)return;
    const image=g.createImageData(640,800);
    const grid=new Float32Array(256*256);
    let seed=739;
    for(let i=0;i<grid.length;i++){
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      grid[i]=seed/4294967296;
    }
    const noise=(x:number,y:number)=>{
      const ix=Math.floor(x),iy=Math.floor(y);
      const f=x-ix,k=y-iy,u=f*f*(3-2*f),v=k*k*(3-2*k);
      const a=(ix&255),b=(ix+1)&255,c=(iy&255)*256,d=((iy+1)&255)*256;
      return (1-v)*((1-u)*grid[c+a]+u*grid[c+b])+v*((1-u)*grid[d+a]+u*grid[d+b]);
    };
    for(let y=0;y<800;y++)for(let x=0;x<640;x++){
      const u=(x-.22*y)/24,v=(y+.22*x)/24;
      const stain=.56*noise(u,v)+.28*noise(u*2,v*2)+.16*noise(u*4,v*4);
      const fibre=noise(6*u,43*v);
      const wear=Math.max(0,Math.min(1,.5+2.9*(stain-.5)+.42*(fibre-.5)));
      const p=(640*y+x)*4;
      image.data[p]=48+164*wear;
      image.data[p+1]=37+142*wear;
      image.data[p+2]=30+103*wear;
      image.data[p+3]=255;
    }
    g.putImageData(image,0,0);
  },[]);
  return <canvas ref={canvas} className="op-paper" width={640} height={800} style={{opacity:strength*.36}} aria-hidden/>;
}
