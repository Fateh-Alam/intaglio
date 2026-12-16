/// <reference types="next/image-types/global" />
"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import warm from "./firebird-warm.jpg";
import azure from "./firebird-azure.jpg";
import vermilion from "./firebird-vermilion.jpg";
import silver from "./firebird-silver.jpg";

type Plate = HTMLCanvasElement | HTMLImageElement;
type Point = [number, number];
const W = 40, H = 50, N = W * H, tile = 40, tau = Math.PI * 2;
const card = { x: 1080, y: 419, width: 470, angle: .095 };
// Aim at the 61% × 66% focal point of the first shot. Transform that mark
// from print coordinates to the 1440 × 900 title composition.
const wheelX = 100 * (card.x + card.width * (.11*Math.cos(card.angle)-.20*Math.sin(card.angle))) / 1440;
const wheelY = 100 * (card.y + card.width * (.11*Math.sin(card.angle)+.20*Math.cos(card.angle))) / 900;
const seed = (n: number) => {
  const x = Math.sin(n * 56.145 + 9.331) * 21348.1;
  return x - Math.floor(x);
};
const unit = (x: number) => Math.max(0, Math.min(1, x));
const sm = (x: number) => {
  x = unit(x);
  return x*x*(3-2*x);
};

function surface(w: number, h: number) {
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  return a;
}

function load(src: string) {
  const photo = new Image();
  photo.src = src;
  return photo.decode().then(() => photo);
}

// The original Time Brush gesture. Stamp a pressure-soft edge into one mask,
// then apply the vermilion pass through it on top of the monochrome print.
const gesture: Point[] = [
  [103,568],[325,429],[787,198],[867,181],[692,310],[292,601],[159,713],
  [536,534],[819,416],[899,404],[712,558],[541,720],[448,802],[647,715],[798,666]
];
function paint(mono: Plate, colour: Plate): Plate {
  const result = surface(768,960);
  const g = result.getContext("2d")!;
  g.save();
  g.scale(.75,.75);
  const r = 116.5;
  let [ax,ay] = gesture[0];
  for (const [bx,by] of gesture) {
    const count = Math.ceil(Math.hypot(bx-ax,by-ay) / (r*.18)) || 1;
    for (let n=1; n<=count; n++) {
      const x=ax+(bx-ax)*n/count, y=ay+(by-ay)*n/count;
      const brush = g.createRadialGradient(x,y,r*.3,x,y,r);
      brush.addColorStop(0,"#fff");
      brush.addColorStop(.78,"#ffffff95");
      brush.addColorStop(1,"#ffffff00");
      g.fillStyle=brush;
      g.fillRect(x-r,y-r,2*r,2*r);
    }
    ax=bx;
    ay=by;
  }
  g.restore();
  g.globalCompositeOperation="source-in";
  g.drawImage(colour,0,0,768,960);
  g.globalCompositeOperation="destination-over";
  g.drawImage(mono,0,0,768,960);
  return result;
}

// The four small plates are local exports of Firebird from Silvergrain.
// Reuse the saved grades so the fast scan never schedules five GPU renders.
async function prepare() {
  const source = await load("/demo.jpg");
  const [gold,red,blue,mono] = await Promise.all(
    [warm,vermilion,azure,silver].map(({src})=>load(src).catch(()=>source))
  );
  const photos: Plate[] = [source,gold,red,blue,mono,paint(mono,red)];
  const sans = getComputedStyle(document.body).getPropertyValue("--font-brand-sans") || "sans-serif";
  // Decode the faces before their first title frame.
  void Promise.allSettled([
    document.fonts.load("800 48px " + sans),
    document.fonts.load('italic 400 48px "Instrument Serif"'),
    document.fonts.load('500 20px "IBM Plex Mono"'),
  ]);
  // One atlas holds 2,000 beads. Each one carries the pigment from exactly
  // one patch of Firebird. All trajectories are independent of frame rate.
  const a=surface(tile*W,tile*H),g=a.getContext("2d")!,tiny=surface(W,H),p=tiny.getContext("2d")!;
  p.imageSmoothingQuality="high";p.drawImage(source,0,0,W,H);
  let pixels;
  try {pixels=p.getImageData(0,0,W,H).data;} catch {}
  const overlay = surface(tile,tile),o=overlay.getContext("2d")!;
  const highlight=o.createRadialGradient(12,9,0,17,16,22);
  ([[0,"#fff9"],[.22,"#fff3"],[.52,"#fff0"],[.87,"#1b0c154b"],[1,"#0d011034"]] as const).forEach(([s,k])=>highlight.addColorStop(s,k));
  o.fillStyle=highlight;o.beginPath();o.arc(20,20,18.2,0,tau);o.fill();
  const beads=[];
  for(let i=0;i<N;i++){
    const j=i*4,u=i%W,v=(i/W)|0,x=u+.5-W/2,y=v+.5-H/2;
    const rgb=pixels?[pixels[j],pixels[j+1],pixels[j+2]]:[224,73,49];
    g.fillStyle="#2813122c";g.beginPath();g.arc(u*tile+21,v*tile+22,17.8,0,tau);g.fill();
    g.fillStyle="rgb("+rgb.join(",")+")";g.beginPath();g.arc(u*tile+20,v*tile+20,18.3,0,tau);g.fill();
    g.drawImage(overlay,u*tile,v*tile);
    const d=Math.hypot(x,y-11)/44;
    beads.push({x,y,u,v,d,birth:.18*seed(i+100)+.28*(1-d),curve:(seed(i+79)-.5)*330,hop:50+seed(i+436)*230,depth:seed(i+618)});
  }
  beads.sort((a,b)=>a.depth-b.depth);
  const grain = surface(240,240),gc=grain.getContext("2d")!;
  const pixels2=gc.createImageData(240,240);
  for(let i=0;i<240*240;i++){
    const n=i*4,b=seed(i)>0.5?255:0;
    pixels2.data[n]=pixels2.data[n+1]=pixels2.data[n+2]=b;pixels2.data[n+3]=Math.floor(13*seed(i+11));
  }
  gc.putImageData(pixels2,0,0);
  return {a,beads,grain,photos,sans};
}

function draw(ctx:CanvasRenderingContext2D, t:number, art:Awaited<ReturnType<typeof prepare>>) {
  const c = ctx, pi = Math.PI, bone = "#f6f1e4", ink = "#17181b", coral = "#ff522e", lilac = "#aaa6ff";
  const paper="#ff5b36", printInk="#211a24";
  const {a,beads,grain,photos,sans}=art;
  const source=photos[0], result=photos[5];
  const frac = (a:number, b:number) => unit((t-a)/(b-a));

  const step = (a:number,b:number) => sm((t-a)/(b-a)), pulse = (a:number,b:number,d:number) => step(a,b)*(1-step(b,d));
  const lerp = (a:number,b:number,r:number) => a+(b-a)*r;
  const spring = (x:number) => 1-Math.cos(6*x)*Math.exp(-6*x);
  const arc = (x:number,y:number,r:number,col:string|CanvasGradient,sy=1) => {
    c.beginPath(); c.ellipse(x,y,r,r*sy,0,0,tau); c.fillStyle=col; c.fill();
  };
  const shadow=(x:number,y:number,r:number,s:number,alpha:number) => {
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,"rgba(47,20,14,"+alpha+")");
    g.addColorStop(1,"rgba(47,20,14,0)");
    c.save();c.translate(x,y);c.scale(1,s);c.translate(-x,-y);arc(x,y,r,g);c.restore();
  };
  const star = (x:number,y:number,r:number,color:string,rotation=0) => {
    c.save(); c.translate(x,y);c.rotate(rotation); c.beginPath();c.moveTo(0,-r);
    for(let i=0;i<4;i++){c.quadraticCurveTo(r*.10,-r*.10,r,0); c.rotate(pi/2);}
    c.fillStyle=color;c.fill();c.restore();
  };
  const text=(s:string,x:number,y:number,sz:number,f:string,col:string,align:CanvasTextAlign="left",spacing=0,max=1800)=>{
    c.save(); c.font=f.replace("@",sz+"px");c.textAlign=align; c.textBaseline="alphabetic";
    if ("letterSpacing" in c) c.letterSpacing=spacing+"px";
    c.fillStyle=col;c.fillText(s,x,y,max);c.restore();
  };
  const heavy="800 @ "+sans+', sans-serif', serif='italic 400 @ "Instrument Serif", serif', mono='500 @ "IBM Plex Mono", monospace';
  function friend(x:number,y:number,r:number,squish:number,turn:number,face:number,blink:number) {
    c.save(); c.translate(x,y); c.rotate(turn); c.scale(r/145/Math.sqrt(squish),squish*r/145);
    const globe=c.createRadialGradient(-56,-76,7,-14,-18,161);
    ([[0,"#ffc39c"],[.23,"#ff8c62"],[.59,coral],[.83,"#e9321f"],[.94,"#bb201e"],[1,"#f45036"]] as const).forEach(([u,k])=>globe.addColorStop(u,k));
    arc(0,0,145,globe);
    c.save();c.beginPath(); c.arc(0,0,144,0,tau);c.clip();
    c.translate(face*128,-4);c.scale(1-Math.min(.88,Math.abs(face)*.56),1);
    for (const side of [-1,1]) {
      c.save(); c.translate(side*46,-13);c.scale(1,1-.94*blink);
      arc(0,2,15,"#ffb680",1.76);arc(0,-2,14,"#922016",1.77);arc(0,0,13,"#1b161f",1.69);
      arc(-3,-9,4.6,bone,1.21);c.restore();
    }
    c.lineCap="round";
    for(const [dy,k] of [[2,"#ff9673"],[-1,"#741517"],[0,"#23151d"]] as const) {
      c.beginPath();c.moveTo(-23,34+dy);c.bezierCurveTo(-10,51+dy,16,50+dy,33,25+dy);
      c.strokeStyle=k;c.lineWidth=10;c.stroke();
    }
    c.restore();
    star(-72,-75,21,"#fff5d8",-.13);star(-90,-54,7,"#ffe6c3");
    c.restore();
  }

  c.save();c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation="source-over";c.imageSmoothingEnabled=true;
  c.shadowColor='transparent'; c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
  c.fillStyle=t<5.3?bone:ink; c.fillRect(0,0,1440,900);
  if(t<4.45) {
    const opening=step(2.05,2.73),air=frac(1.22,2.05);
    const jump=4*air*(1-air);
    const press=pulse(.85,1.10,1.25),impact=pulse(1.97,2.065,2.28);
    const shake=Math.sin(frac(2.05,2.5)*tau*2)*(1-step(2.05,2.5))*12;
    const floor=616+shake+430*opening;
    const wall=c.createLinearGradient(0,0,0,floor+130);
    wall.addColorStop(0,"#fffcef");wall.addColorStop(.59,bone);wall.addColorStop(.86,"#ded8c8");
    wall.addColorStop(.92,"#ebe5d6");wall.addColorStop(1,bone);
    c.fillStyle=wall;c.fillRect(0,0,1440,900);
    if(opening<1) {
      const side=opening*620+press*10-28*jump;
      const bob=11*Math.sin(t*3);
      text("First",508-side,541+shake+bob,222,heavy,ink,"right",-9,450);
      text("Light",894+side,541+shake-bob,222,heavy,ink,"left",-9,470);
      star(249-side,280+bob,31+11*jump,lilac,.1+t*.58);
      star(1227+side,235-bob,55+9*jump,coral,t*.55);
      star(1302+side,281-bob,16,ink,-t*.21);
      shadow(700,floor,214+40*jump,.21,.21*(1-opening)*(1-jump*.7));
      shadow(700,floor,124,.12,.34*(1-jump)*(1-opening));
      text("S I L V E R G R A I N",720,793+200*opening,20,mono,ink,"center",2.2);
    }
    if (t<2.5) {
      const s=1+.035*Math.sin(t*5)-press*.29+.16*pulse(1.1,1.27,1.48)-impact*.46;
      const r=(145+3*Math.cos(5*t))*(1-step(2.09,2.49));
      friend(700+20*air-30*Math.sin(pi*air),616-r*s-247*jump+shake,r,s,
        -.13+.1*Math.sin(t*4)+tau*sm(air),-.22+.48*step(.42,.7)-.26*step(.95,1.21),pulse(.45,.54,.66)+press*.74);
    }
    if(t>=2.05 && t<2.94) {
      const b=frac(2.05,2.94);
      for(let i=0;i<32;i++){
        const u=seed(i+8)*pi;
        const x=720+Math.cos(u)*b*(600+seed(i)*750);
        const y=593-b*Math.sin(u)*(1900+seed(i)*1200)+b*b*1600;
        star(x,y,(1-b)*seed(110+i)*32,[coral,ink,lilac][i%3],i+b*tau);
      }
    }
  }
  const zoom=step(3.39,4.66), settle=frac(6.61,8.17);
  const drop=1-(1-settle)**3*(1+3*settle);
  const bounce=Math.sin(frac(7.88,8.50)*tau*1.3)*(1-step(7.88,8.5));
  const cx=lerp(720,card.x,drop),cy=lerp(450,card.y,drop)+shakeY()+16*bounce;
  function shakeY() {return 8*Math.sin(5*t)*(1-step(3.07,3.67));}
  const tilt=card.angle*drop+.117*Math.sin(drop*pi)+.017*bounce;
  const width=lerp(638+923*zoom,card.width,drop)-bounce*11, height=width*1.25;
  if(t>=2.05 && t<3.50) {
    // Unique ballistic arc for each grain, then a damped landing.
    const dx=width/W;
    for(const b of beads){
      const u=unit((t-2.05-b.birth*.59)/(.70+b.d*.45+.16*b.depth));
      if(u<=0)continue;
      const q=1-(1-u)**3*(1+2*u), hop=4*u*(1-u);
      const x=lerp(720,cx+b.x*dx,q)+b.curve*hop;
      const y=lerp(586,cy+b.y*dx,q)-b.hop*hop;
      const r=dx*(sm(u*5)+hop*(.15+1.7*b.depth))*.5;
      if(x<-r||x>1440+r||y<-r||y>900+r) continue;
      c.drawImage(a,b.u*tile,b.v*tile,tile,tile,x-r,y-r,2*r,2*r);
    }
  }
  if(t>=3.50 && t<4.45)c.drawImage(a,cx-width/2,cy-height/2,width,height);
  if (t>=4.45) {
    c.save();
    c.translate(cx,cy);
    c.rotate(tilt);
    if (t<5.3) {
      c.drawImage(a,-width/2,-height/2,width,height);
      // The photograph locks into focus dot by dot as the scan crosses it.
      c.beginPath();
      for(let u=0;u<W;u++){
        const m=unit((t-4.42-u*.0038)/.63);
        const start=-height/2;
        c.rect(-width/2+width*u/W-.4,start,width/W+.8,height*m);
      }
      c.clip();
    }
    if(t>6.61) {
      const lift=drop*17;
      c.shadowColor="#000b";c.shadowBlur=50;c.shadowOffsetY=22;
      c.fillStyle=paper;c.fillRect(-width/2-lift,-height/2-lift,width+2*lift,height+6*lift);
      c.shadowColor="transparent";c.shadowBlur=0;c.shadowOffsetY=0;
      text("Firebird",-width/2+7,height/2+57,48,serif,printInk,"left",0,width-85);
      star(width/2-24,height/2+41,21,printInk,.24);
    }
    const draw=(photo:Plate)=>c.drawImage(photo,-width/2,-height/2,width,height);
    draw(t>=6.59?result:source);
    if(t>5.19 && t<6.59) {
      for(let i=1;i<=5;i++){
        const x=width*(-.64+1.28*step(5.19+(i-1)*.127,6.08+(i-1)*.127));
        c.save(); c.beginPath();c.moveTo(-width/2,-height/2);c.lineTo(x+.093*height,-height/2);c.lineTo(x-.093*height,height/2);
        c.lineTo(-width/2,height/2);c.closePath();c.clip();draw(i===5?result:photos[i]||source);
        if(x>-.55*width&&x<.55*width){
          c.translate(x,0);c.rotate(.184);c.fillStyle=[ink,coral,bone,lilac,ink,coral][i];c.fillRect(-6,-height,8,height*2);
        }
        c.restore();
      }
    }
    c.restore();
  }
  if(t>6.7) {
    const label="Silvergrain";
    const arrived=step(6.78,7.87);
    // Unroll the lettering from beneath the moving edge of the print.
    const edge=(y:number)=>cx-(width*.5+17*drop)/Math.cos(tilt)-Math.tan(tilt)*(y-cy);
    c.save();c.beginPath();c.moveTo(0,0);c.lineTo(edge(0),0);c.lineTo(edge(900),900);c.lineTo(0,900);c.clip();
    const x=72-785*(1-arrived);
    text(label,x,516+3*(1-arrived),140,heavy,bone,"left",-5,687);
    text("First Light",x+10,628+50*(1-step(7.42,8.10)),93,serif,lilac,"left",-2);
    const land=frac(7.40,8.42),hop=Math.sin(land*pi)*118;
    const reb=frac(8.42,8.93),lastHop=4*reb*(1-reb)*26;
    const squash=1-.28*pulse(8.34,8.43,8.55)-.09*pulse(8.86,8.94,9.05);
    if(land>0) {
      const from=894-721*(1-(1-land)**2)+14*reb;
      friend(from,229-hop-lastHop+80*(1-squash)+3*Math.sin(t*4),85,squash,-.16+tau*(1-land),
        .08+.18*step(8.9,9.6),pulse(8.37,8.43,8.61)+pulse(9.46,9.52,9.60));
    }
    if(t>8.37){
      const u=frac(8.37,9.08);
      star(337,138,47*spring(u),coral,.2+tau*(1-sm(u)));
      star(389,202,17*spring(unit(u*1.35)),lilac,-.3+u);
      star(321,218,11*spring(unit(u*1.65)),bone,.16-u);
    }
    c.restore();
  }
  // Fixed paper tooth stays locked to the camera, including on a scrub.
  c.fillStyle=c.createPattern(grain,"repeat")!;c.fillRect(0,0,1440,900);
  c.restore();
}

type TitleProps = { seconds: number; still: boolean; hidden: boolean };
export function ClayTitle({seconds, still, hidden}: TitleProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [art,setArt] = useState<Awaited<ReturnType<typeof prepare>>>();
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    let active = true;
    prepare().then(
      art => { if (active) setArt(art); },
      () => { if (active) setFailed(true); },
    );
    return () => { active=false; };
  },[]);

  // Hold artwork instead of interpolating or scaling on reduced motion.
  const t = still ? seconds < 3 ? 0 : seconds < 6 ? 3.5 : 9.1 : seconds;
  useLayoutEffect(()=>{
    const output=canvas.current;
    if(!art||!output)return;
    const ctx=output.getContext("2d",{alpha:false});
    if(ctx) draw(ctx,t,art);
  },[art,t]);

  // Match the wheel in the print to the negative's camera mark at second 0.
  // Both plates share that centre through the dissolve, even on letterboxing.
  const zoom = sm((t-9.16)/.83);
  const width = Math.max(1, Math.min(window.innerWidth,window.innerHeight*1.6));
  const aspect = window.innerWidth / window.innerHeight;
  const stacked = window.innerWidth<=760 && aspect<1.15;
  const fit = stacked ? Math.min(2.05,1/aspect) : Math.min(1,1.57/aspect);
  const scale = 1.53 * (fit+(1-fit)*.85) * window.innerWidth / width * 1440 / card.width;
  const left = stacked ? 1.68 : 20, top = stacked ? -12.9 : 1;
  const transform = "translate(calc("+(-50-zoom*(wheelX-50))+"% + "+(zoom*left)+"vw),calc("+(-50-zoom*(wheelY-50))+"% + "+
    (zoom*top)+"dvh)) rotate("+(-card.angle*zoom)+"rad) scale("+(1+(scale-1)*zoom)+")";
  return <div className="op-clay" hidden={hidden} style={{opacity:1-sm((t-9.45)/.54)}}>
    {art ? <canvas ref={canvas} width={1440} height={900} style={{transform, transformOrigin:wheelX+"% "+wheelY+"%"}}
      role="img" aria-label="A ball of clay springs into two thousand grains of Firebird. A vermilion brush stroke develops on the silver print."/> :
      <h1>{failed?"Silvergrain":"First Light"}</h1>}
  </div>;
}
