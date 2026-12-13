"use client";

import { useLayoutEffect, useRef } from "react";

// Cross section of the housing, from the glass seat to the rounded grip.
// Each knot gives radius, surface height and unlit pigment. A small normal
// map is cheaper than tessellating the 168 flutes on a Retina display.
const profile = [
  [630, -26, 0x0a090e], [638,-4,0x211a1c],[644,0,0x493536],
  [649,-5,0x1a1116],[659,-5,0x392d32],[663,0,0x30262b],
  [670,2,0x332c2d],[676,-1,0x161419],[682,6,0x3c3737],
  [688,8,0x594d49],[691,8,0x151418],[703,8,0x19191d],
  [710,11,0x0a090c],[720,17,0x332f2f],[727,17,0x453b38],
  [731,14,0x130f10],[734,14,0x171416],[738,17,0x311b17],
  [742,20,0xc63718],[752,28,0xee3a12],[770,32,0xff521d],
  [846,34,0xff511c],[860,32,0xfe4d17],[872,27,0xf84212],
  [875,26,0x93220a],[879,26,0x98250c],[884,29,0xfa4919],
  [899,28,0xfc4410],[915,27,0xff4916],[969,15,0xfb4014],
  [982,10,0xe5340b],[992,-1,0xa6270e],[1000,-26,0x58150b],
];
const saturate=(n:number)=>Math.min(1,Math.max(n,0));
const radians=Math.PI/180;
let shell: HTMLCanvasElement | null=null;

function mould() {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=1400;
  const ctx=canvas.getContext("2d");
  if(!ctx)return canvas;
  const image=ctx.createImageData(1400,1400);
  const table=Array.from({length:1002},(_,r)=>{
    const k=Math.max(1,profile.findIndex(v=>v[0]>=r));
    const a=profile[k-1],b=profile[k],u=saturate((r-a[0])/(b[0]-a[0]));
    const rgb=[16,8,0].map(s=>((a[2]>>s)&255)*(1-u)+((b[2]>>s)&255)*u);
    return {rgb,slope:(b[1]-a[1])/(b[0]-a[0]),grip:saturate((r-887)/18)*saturate((988-r)/19)};
  });
  let seed=512;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let y=0;y<1400;y++){
    for(let x=0;x<1400;x++){
      const dx=x-699.5,dy=y-699.5,r=Math.sqrt(dx*dx+dy*dy),j=Math.round(r/.7);
      if(j<630||j>1000)continue;
      const {rgb,slope,grip}=table[j];
      const u=dx/r,v=dy/r;
      const groove=grip?168*Math.atan2(v,u):0;
      const ridges=grip*Math.sin(groove)*.92;
      const sx=slope*u-ridges*v,sy=slope*v+ridges*u;
      const inv=1/Math.sqrt(1+sx*sx+sy*sy);
      const sun=(.71+.32*sx+.64*sy)*inv;
      const side=-u*.34-v*.66;
      const spec=Math.max(0,(.924+.17*sx+.34*sy)*inv)**22;
      const rim=Math.max(0,(.55-.8*sx-.22*sy)*inv)**10;
      const bounce=(.48+.61*sun+side*.14)*(1-.19*grip*(1-Math.cos(groove)));
      const fleck=(random()+random()+random()-1.5)*15-(random()<.015?random()*19:0);
      const shine=(spec*(j>740?53:103)+rim*68)*(1+side*.27);
      const i=4*(y*1400+x);
      for(let c=0;c<3;c++)image.data[i+c]=rgb[c]*bounce+shine*(1-c*.11)+fleck;
      image.data[i+3]=255*saturate(700.5-r)*saturate(r-440);
    }
  }
  ctx.putImageData(image,0,0);
  return canvas;
}

// Set type along the physical ring with a constant angular pitch.
function arc(text:string,angle:number,pitch:number,reverse=false){
  return [...text].map((glyph,i)=><text key={i} x="0" y={reverse?411:-394}
    transform={"rotate("+(angle+(i-(text.length-1)/2)*pitch*(reverse?-1:1))+")"}>{glyph}</text>);
}

export function Lens() {
  const plate=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const ctx=plate.current?.getContext("2d");
    if(ctx)ctx.drawImage(shell??=mould(),0,0);
  },[]);
  return <>
    <div className="sg-coating">
      <svg viewBox="0 0 1000 1000" aria-hidden>
        <defs>
          <linearGradient id="sg-refraction" x1="0%" x2="94%" y1="18%" y2="69%">
            <stop stopColor="#c0f8ff" stopOpacity=".57"/><stop offset=".5" stopColor="#87dfdf" stopOpacity=".09"/><stop offset="1" stopColor="#89ceff" stopOpacity="0"/>
          </linearGradient>
          <filter id="sg-defocus"><feGaussianBlur stdDeviation="8"/></filter>
        </defs>
        <g filter="url(#sg-defocus)" fill="url(#sg-refraction)">
          <path d="M77 482Q113 119 510 81Q660 86 718 174L586 282Q280 169 77 482Z"/>
          <path d="M147 412Q314 198 552 297L517 331Q331 261 147 412Z"/>
          <path fill="#febf7b" opacity=".22" d="M919 626Q878 838 649 912L624 886Q840 790 919 626Z"/>
          <ellipse fill="#8b8ff1" cx="740" cy="683" rx="72" ry="39" opacity=".13" transform="rotate(-40 740 683)"/>
        </g>
      </svg>
    </div>
    <div className="sg-barrel"><canvas width={1400} height={1400} ref={plate}/></div>
    <svg className="sg-engraving" viewBox="-500 -500 1000 1000" aria-hidden>
      <g textAnchor="middle" fill="#351509" fontWeight="780" fontSize="31">
        {arc("SILVERGRAIN",0,4.1)}
        {arc("FIRST LIGHT",0,3.6,true)}
      </g>
      <g stroke="#d9d0bf" strokeWidth="1.45">
        {Array.from({length:180},(_,i)=><path key={i} d={"M0 -360v"+(i%5===0?11:5)}
          opacity={i%5===0?.93:.59} transform={"rotate("+2*i+")"}/>)}
      </g>
      <g fontSize="23" fontWeight="700" textAnchor="middle" fill="#351509">
        {["1.4","2","2.8","4","5.6","8","11","16","22"].map((n,i)=><text key={n} y="-397" transform={"rotate("+(46+i*11)+")"}>{n}</text>)}
      </g>
      <path d="M366 -10v20l17 -10Z" fill="#fff2cf"/>
      {[-145,-35,36,145].map(a=><g key={a} transform={"translate("+403*Math.sin(a*radians)+" "+-403*Math.cos(a*radians)+")"}>
        <circle r="8" fill="#ffd3a1" cy="1.5"/><circle r="8" fill="#692512"/><circle r="5.5" fill="#2d1a15"/>
      </g>)}
    </svg>
  </>;
}
