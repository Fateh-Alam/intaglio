"use client";
import {useLayoutEffect, useRef} from "react";
import {stampImpact} from "./score";

const colors=["#ff5627","#ffba34","#ffe8b4","#a7bdea","#f8f4e9","#86cdb0"];
const TAU=Math.PI*2;

// The cutter leaves holes, curled strips and little four-point glints.
// Launch the pieces from the print edges, with drag, gravity and a spin
// around their long axes. Keep the controls unobstructed.
export function PaperBurst({completed}:{completed:boolean}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current!;
    const ctx=el.getContext("2d");
    const paper=el.parentElement?.querySelector<HTMLElement>(".op-photo");
    if(!ctx||!paper)return;
    const bounds=paper.getBoundingClientRect();
    // The fourth, lower shutter note is the instant the seal hits the print.
    // Keep the real button mounted so keyboard focus survives a repeat.
    const seal=paper.querySelector(".op-sticker");
    const press=seal?.animate([
      {opacity:0,scale:"2.05",rotate:"-24deg"},
      {opacity:1,scale:"1.42",rotate:"3deg",offset:.39},
      {opacity:1,scale:".88",rotate:"16deg",offset:.6},
      {scale:"1.055",rotate:"11deg",offset:.76},
      {opacity:1,scale:"1",rotate:"13deg"}
    ],{duration:600,delay:stampImpact*1000-360,fill:"backwards"});
    const impact=seal&&paper.animate([
      {transform:"translate(-50%,-50%) rotate(0deg)"},
      {transform:"translate(-50%,-49%) rotate(2.3deg)",offset:.15},
      {transform:"translate(-50%,-50.4%) rotate(-1deg)",offset:.4},
      {transform:"translate(-50%,-50%) rotate(.38deg)",offset:.68},
      {transform:"translate(-50%,-50%) rotate(0deg)"}
    ],{duration:570,delay:stampImpact*1000-8,easing:"ease-out"});
    const unit=Math.max(.78,Math.min(1.6,bounds.width/455));
    const scale=Math.min(2,devicePixelRatio||1);
    el.width=Math.round(innerWidth*scale);
    el.height=Math.round(innerHeight*scale);
    ctx.scale(scale,scale);
    let seed=12345;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const pieces=Array.from({length:completed?52:20},(_,i)=>{
      const side=i%2?1:-1;
      const hit=completed&&i<20;
      return {
        hit,
        x:hit?bounds.right-unit*10:bounds.left+bounds.width*(.5+side*(.41+random()*.08)),
        y:hit?bounds.top+unit*34:bounds.top+bounds.height*(.31+random()*.44),
        vx:hit?unit*(i%2?108+random()*126:-315-random()*407):side*(36+random()*245)*unit,
        vy:hit?unit*(i%2?random()*468-55:-235-random()*193):-(310+random()*560)*unit,
        radius:(2.4+random()*6.2)*unit,
        speed:4+random()*9, offset:random()*TAU,
        start:(hit?stampImpact:0)+random()*.11, color:hit?(i%2?"#ff592c":"#ffae38"):colors[Math.floor(random()*colors.length)],
      };
    });
    const start=performance.now();
    let raf=0;
    const draw=(now:number)=>{
      const elapsed=(now-start)/1000;
      ctx.clearRect(0,0,innerWidth,innerHeight);
      if(elapsed>2.10+stampImpact)return;
      pieces.forEach((p,i)=>{
        const t=elapsed-p.start;
        if(t<0 || t>1.96)return;
        const drag=(1-Math.exp(-1.38*t))/1.38;
        const spin=p.speed*t+p.offset;
        const x=p.x+p.vx*drag+14*t*Math.cos(spin);
        const y=p.y+p.vy*drag+350*t*t*unit;
        ctx.save();
        ctx.translate(x,y);
        ctx.rotate(spin*.59);
        ctx.scale(p.radius,p.radius*(.59+.41*Math.sin(spin)));
        ctx.globalAlpha=Math.min(1, (1.96-t)*2.1,t*20);
        ctx.fillStyle=p.color;
        ctx.strokeStyle=p.color;
        ctx.beginPath();
        if((p.hit&&i%3===0)||(!p.hit&&i%4===0)){
          // A strip punched by the film gate, with the negative space cut out.
          ctx.scale(1.13,1.13);
          ctx.roundRect(-1.15,-2.1,2.3,4.2,.24);
          for(let j=-1;j<=1;j++)ctx.roundRect(-.65,j*1.25-.37,1.3,.74,.18);
          ctx.fill("evenodd");
        }else if(p.hit&&i%3===1){
          ctx.moveTo(-1.76,1.6);ctx.quadraticCurveTo(-.75,-1.66,2,-1.6);
          ctx.lineTo(.68,.72);ctx.closePath();ctx.fill();
        }else if(i%5===0){
          for(let n=0;n<8;n++){
            const k=n%2?.38:1.7;
            ctx.lineTo(k*Math.cos(n*TAU/8),k*Math.sin(n*TAU/8));
          }
          ctx.fill();
        }else if(i%7===0){
          ctx.moveTo(-1,-1.8);
          ctx.bezierCurveTo(2.2,-2.1,-1.9,2.1,1,1.7);
          ctx.lineWidth=.65;ctx.stroke();
        }else{
          ctx.roundRect(-.78,-1.1,1.56,2.2,i%2?.39:.78);ctx.fill();
        }
        ctx.restore();
      });
      raf=requestAnimationFrame(draw);
    };
    raf=requestAnimationFrame(draw);
    return ()=>{cancelAnimationFrame(raf);press?.cancel();impact?.cancel();};
  },[completed]);
  return <canvas ref={ref} className="sg-pop" aria-hidden/>;
}

// Four notes orbit the wheel, then the colour plates register in three hits.
export function Sparks({id,seconds}:{id:string;seconds:number}) {
  const ink=id==="fx:risograph";
  const notes=ink?[.23,1.48,2.73]:[0,.47,.63,1.56];
  const palette=ink?["#da3063","#007585","#ffffbb"]:colors;
  return <svg aria-hidden className="sg-accents" viewBox="0 0 1000 1250">
    {notes.map((at,i)=>{
      const t=(seconds-at)/.84;
      if(t<0||t>1)return null;
      const a=(id==="mixer"?3.5:.9)+i*1.27;
      const cx=ink?388+i*100:610+225*Math.cos(a);
      const cy=ink?580+i*46:825+225*Math.sin(a);
      return <g key={at} transform={"translate("+cx+" "+cy+")"} fill={palette[i]} opacity={Math.min(1,t*12,(1-t)*2)}>
        {Array.from({length:7},(_,j)=>{
          const angle=j/7*TAU+.42*i;
          const r=(ink?135:51)*(1-(1-t)**3)*(1+.31*Math.cos(18*j));
          return <path key={j} transform={"translate("+r*Math.cos(angle)+" "+r*Math.sin(angle)+") rotate("+(180*t+j*36)+") scale("+((ink?1.5:1)*(1-t*t))+")"}
            d={j%2?"M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10Z":"M-2-4H2V4H-2Z"}/>;
        })}
      </g>;
    })}
  </svg>;
}
