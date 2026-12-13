"use client";

import {useEffect, useRef} from "react";
import { Lens } from "./Lens";

// A swept, ribbed clay blade. Render the height field once. During the reveal
// we only move rigid leaves, so large windows don't have to relight every pixel.
function cast() {
  const side = 1232, half = side / 2;
  const leaf = document.createElement("canvas");
  leaf.width = 522;
  leaf.height = 800;
  const ctx = leaf.getContext("2d")!;
  const data = ctx.createImageData(leaf.width,leaf.height);
  const arc = 2 * Math.PI / 9;
  const clamp = (x:number) => Math.max(0, Math.min(1,x));
  const bevel = (x:number) => Math.sqrt(1-(1-clamp(x))**2);
  const height = (x:number, y:number) => {
    const r = Math.hypot(x,y);
    const v = (r-163)/411;
    const a = Math.atan2(y,x) / arc + .87*v + .18*Math.sin(v*Math.PI);
    const t = Math.min(Math.max(a,0),1);
    const belly = Math.sin(Math.PI*t);
    const edge = Math.min(
      r-164 + 18*belly - 13*Math.cos(t*Math.PI),
      530-r + 50*belly + 13*Math.cos(t*Math.PI),
      r*a*.55 + 1, r*(1-a)*.55 + 1
    );
    if(edge<0) return -1;
    const ridges = Math.cos(2*Math.PI*(a*22+.16*Math.sin(v*4)));
    const rib = (.34+.55*v)*ridges*clamp(edge/15)*clamp((v-.29)*6);
    return 34*bevel(edge/37) + 44*belly + 12*Math.sin(v*Math.PI) + rib;
  };
  let seed=24;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  // The local casting spans x = 92…614, y = -435…365.
  for(let j=0;j<leaf.height;j++) for(let i=0;i<leaf.width;i++){
    const x=i+92,y=j-435,z=height(x,y);
    if(z<0)continue;
    const dx=(height(x+1,y)-height(x-1,y))*.5;
    const dy=(height(x,y+1)-height(x,y-1))*.5;
    const n=1/Math.sqrt(1+dx*dx+dy*dy);
    const light=(.66-.27*dx+.7*dy)*n;
    const shine=Math.max(0,(.9-.13*dx+.41*dy)*n)**16;
    const noise=(random()+random()+random()-1.5)*14-(random()<.012?random()*29:0);
    const k=(j*leaf.width+i)*4;
    const rim=clamp((Math.hypot(x,y)-158)/138);
    const b=.52+.50*light+.16*rim;
    data.data[k]=237*b+noise+20*shine;
    data.data[k+1]=Math.max(14,100*b-53)+noise+58*shine+16*rim;
    data.data[k+2]=Math.max(3,52*b-35)+noise+34*shine;
    data.data[k+3]=255*clamp(z/12);
  }
  ctx.putImageData(data,0,0);
  return {leaf,half,side};
}

export function Aperture({depart}:{depart:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const art=useRef<ReturnType<typeof cast> | null>(null);
  useEffect(()=>{
    const el=canvas.current!;
    const ctx=el.getContext("2d");
    if(!ctx)return;
    const {leaf,half,side}=art.current??=cast();
    el.width=el.height=side;
    const reduce=window.matchMedia("(prefers-reduced-motion: reduce)");
    let request=0;
    const start=performance.now();
    function frame(now:number){
      const t=reduce.matches?1:Math.min(1,(now-start)/(depart?850:1240));
      const v=depart?t*t*(3-2*t):(1-t)**4*.28;
      ctx!.setTransform(1,0,0,1,half,half);
      ctx!.clearRect(-half,-half,side,side);
      for(let i=0;i<9;i++){
        ctx!.save();
        const angle=i*2*Math.PI/9+v*.70;
        ctx!.rotate(angle);
        ctx!.translate(92+v*295,-435);
        ctx!.translate(344,327);
        ctx!.rotate(-v*.45);
        ctx!.translate(-344,-327);
        ctx!.globalAlpha=1;
        ctx!.drawImage(leaf,0,0);
        ctx!.restore();
      }
      if(t<1)request=requestAnimationFrame(frame);
    }
    frame(start);
    return ()=>cancelAnimationFrame(request);
  },[depart]);
  return <div aria-hidden className="op-iris">
    <div className="sg-barrel-back"/>
    <div className="op-glass"/>
    <div className="sg-blades"><canvas ref={canvas}/></div>
    <Lens/>
  </div>;
}
