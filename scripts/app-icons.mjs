// Deterministic Mac artwork drawn from the same Edgeprint outlines as the editor.
// Run node scripts/app-icons.mjs to regenerate the bundles and Settings previews.
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import catalog from "../src-tauri/app-icons.json" with { type: "json" };
import outlines from "../app/components/brand/edgeprint.json" with { type: "json" };

function draw({id,mark}){
  const canvas=document.createElement("canvas");
  const size=1024;
  canvas.width=canvas.height=size;
  const c=canvas.getContext("2d");
  const tau=2*Math.PI;
  // Work in the 1024 px icon grid. Keep the macOS optical margin.
  const path=d=>new Path2D(d);
  function rect(x,y,w,h,r=0){const p=path(); p.roundRect(x,y,w,h,r); return p;}
  function circle(x,y,r){const p=path();p.arc(x,y,r,0,tau);return p;}
  function colors(g,stops){
    stops.forEach((v,i)=>Array.isArray(v)?g.addColorStop(...v):g.addColorStop(i/(stops.length-1),v));
    return g;
  }
  const lin=(x,y,u,v,...s)=>colors(c.createLinearGradient(x,y,u,v),s);
  const rad=(x,y,r,...s)=>colors(c.createRadialGradient(x,y,0,x,y,r),s);
  const metal=(x,y)=>colors(c.createConicGradient(.1,x,y),["#474953","#e5eceb","#979898","#33363b","#eeeeea","#757783","#323235","#f8fbfa","#474953"]);
  function fill(shape,color){c.fillStyle=color;c.fill(shape,"evenodd");}
  function stroke(shape,width,color){c.strokeStyle=color;c.lineWidth=width;c.stroke(shape);}
  function group(f){c.save();f();c.restore();}
  function clip(p,f){group(()=>{c.clip(p,"evenodd");f();});}
  function at(x,y,angle,f){group(()=>{c.translate(x,y);c.rotate(angle);f();});}
  function shadow(shape,color,y,blur,tint="#0009"){
    group(()=>{c.shadowColor=tint;c.shadowOffsetY=y;c.shadowBlur=blur;fill(shape,color);});
  }
  function lift(p,face,edge,depth=12){
    group(()=>{c.translate(0,depth);shadow(p,edge,16,26,"#0007");});
    for(let i=depth;i>0;i-=2)group(()=>{c.translate(0,i);fill(p,edge);});
    fill(p,face);
    clip(p,()=>stroke(p,5,lin(0,160,0,840,"#ffffffbb","#ffffff22","#0003")));
  }
  function stamp(x,y,w){const p=path();p.addPath(path(mark),new DOMMatrix().translate(x-w/2,y-.505*w).scale(w/100));return p;}
  function sparkle(x,y,r){
    const p=path("M0 -1 Q.1 -.1 1 0 Q.1 .1 0 1 Q-.1 .1 -1 0 Q-.1 -.1 0 -1Z");
    const s=path();s.addPath(p,new DOMMatrix().translate(x,y).scale(r));return s;
  }
  function grid(spacing,color){
    for(let i=512%spacing;i<1024;i+=spacing){
      fill(rect(i,0,1.8,1024),color); fill(rect(0,i,1024,1.8),color);
    }
  }
  // The shoulder has continuously varying curvature instead of four quarter circles.
  const tile=path("M512 100H632C750 100 807 105 861 159S924 275 924 392V632C924 750 919 807 865 861S749 924 632 924H392C274 924 217 919 163 865S100 749 100 632V392C100 274 105 217 159 163S275 100 392 100Z");
  function body(paint,draw){
    shadow(tile,"#141419",13,23,"#0004");
    fill(tile,paint);
    clip(tile,()=>{
      draw();
      stroke(tile,11,lin(512,100,512,924,"#ffffff80","#ffffff12","#00000032"));
      stroke(tile,3,"#0002");
    });
  }
  function lens(){
    const ring=(r,w,face)=>stroke(circle(512,512,r),w,face);
    shadow(circle(512,510,349),"#191721",20,33);
    ring(342,18,metal(512,512));ring(324,18,"#0f0f16");
    for(let i=0;i<168;i++) at(512,512,tau*i/168,()=>fill(rect(-2,296,4,31),"#adb0bd70"));
    ring(291,10,metal(512,512));ring(272,20,"#070710");ring(260,4,"#685e7d");
    const glass=circle(512,512,250);
    fill(glass,rad(476,480,289,"#0b031d","#1b1542","#4944bd","#150e28","#008ea3","#082343"));
    for(let i=0;i<9;i++) at(512,512,tau*i/9,()=>{
      fill(path("M -74 -84 Q 30 -214 148 -168 Q 95 -193 2 -110 Z"),"#7367e377");
    });
    ring(208,4,"#b4d4ff40"); ring(188,5,"#141539"); ring(151,4,"#43eeff60");
    fill(circle(512,512,122),rad(530,555,144,"#1b1c59","#010310","#060715"));
    clip(glass,()=>{
      fill(glass,rad(374,340,194,"#fffefaee","#a390ff88","#9e7cff00"));
      fill(glass,rad(594,729,212,"#ff66aeaa","#f400ff00"));
      fill(sparkle(400,387,65),"#fff");fill(circle(578,585,23),"#72faffe0");
    });
    fill(circle(512,190,12),"#ff643b");
  }

  switch(id){
    case "edgeprint":
      body(lin(230,104,804,908,"#46464c","#1c1d23","#08090d"),()=>{
        fill(tile,rad(299,176,615,"#fffded18","#ffffff00"));
        const logo=stamp(512,495,692);
        lift(logo,lin(262,217,755,788,"#fffff6","#eae7dd","#bbbbba","#fffef6","#c8c6c5"),"#767577",17);
        fill(circle(754,488,15),"#ff673e");
      });
      break;
    case "iris":
      body(lin(274,100,780,896,"#9593ae","#353049","#232134"),lens);
      break;
    case "cherry":
      body(rad(310,215,826,"#ff7259","#ff262d","#b4002b","#64072e"),()=>{
        const s=stamp(512,508,682);
        shadow(s,"#720322",5,32,"#5d001be0");
        stroke(s,9,lin(0,220,0,800,"#7c041a","#ff8b6f"));
        clip(s,()=>{
          fill(s,lin(350,200,612,850,"#d40720","#ff604a","#ff8873","#fe3d27"));
          stroke(s,31,"#99001155");stroke(s,12,"#ffc3a35c");
        });
        fill(tile,rad(360,170,410,"#fff3","#fff0"));
      });
      break;
    case "alpenglow":
      body(lin(0,110,0,890,"#503875","#f48570","#ffcb7f","#fb8a59"),()=>{
        fill(tile,rad(594,454,345,"#ffef8eaa","#ffec8500"));
        fill(circle(594,454,202),lin(0,258,0,655,"#fffbe8","#ffec92","#ffa25d"));
        for (const [d,light,dark] of [
          ["M60 628L225 430L397 599L678 477L759 527L944 384L980 972H60Z","#da6157","#932a52"],
          ["M55 693L253 545L466 328L695 625L836 514L981 670V970H55Z","#7c345b","#331c57"],
          ["M46 863L302 646L408 699L585 535L700 631L987 450V990H46Z","#3e295a","#141632"],
          ["M62 705L322 800L599 677L705 747L967 617V965H62Z","#241c3b","#100e27"]
        ])shadow(path(d),lin(0,415,0,918,light,dark),-3,15,"#3a003545");
        fill(path("M466 328L253 545L340 495L316 560L426 441L476 456L458 418L555 444Z"),"#ffc1a4");
        fill(stamp(513,805,112),"#fff6e3");
      });
      break;
    case "prism":
      body(rad(353,241,809,"#2e273e","#141021","#090914"),()=>{
        c.globalCompositeOperation="screen";
        for(const [x,y,base,shade] of [[510,382,"#ff2349","#b20234"],[371,612,"#024cff","#1117ca"],[653,612,"#00e78e","#048b8e"]]){
          const p=circle(x,y,216); shadow(p,rad(x-60,y-104,352,base,base,shade),0,72,shade+"ab");
          stroke(p,5,"#ffffff55");
          fill(p,rad(x-97,y-134,146,"#ffffff50","#ffffff00"));
        }
      });
      break;
    case "matcha":
      body(lin(150,115,847,900,"#e2fe95","#b0d849","#77932a"),()=>{
        const p=stamp(512,489,665);
        lift(p,lin(243,211,752,875,"#4d6631","#1c3920","#092611"),"#15250e",26);
        fill(circle(745,482,13),"#f8ffd1");
        fill(sparkle(817,228,75),"#fcffe6");
        fill(sparkle(210,740,36),"#fcffe6");
      });
      break;
    case "afterglow":
      body(lin(135,820,833,144,"#260c38","#0b071c","#331138"),()=>{
        for (let k=0;k<6;k++) at(512,512,-.32,()=>{
          const p=path("M-630 285 C-205 301 -352 -248 16 -87 C379 72 222 -355 598 -338");
          c.translate(0,46*k-90);
          const col=["#570fcb","#b000dc","#fa187d","#ff542e","#ffb02a","#ffe870"][k];
          c.shadowBlur=48;c.shadowColor=col;stroke(p,35,col);
        });
        fill(sparkle(308,321,73),"#ffdfbe");fill(sparkle(727,713,46),"#ffdfbe");
      });
      break;
    case "instant":
      body(lin(150,120,730,890,"#ffcd5e","#fa8d1a","#d74511"),()=>{
        at(491,490,-.20,()=>{
          shadow(rect(-265,-275,530,605,18),"#d3b795",22,36,"#682308aa");
          fill(rect(-225,-235,450,450,2),"#401f39");
        });
        at(537,514,.145,()=>{
          shadow(rect(-262,-302,524,605,18),"#ece4db",16,29,"#4e100888");
          fill(rect(-262,-304,524,600,18),lin(-260,-306,240,291,"#fffefe","#f4e7d6"));
          const picture=rect(-222,-263,444,444,5);
          fill(picture,lin(0,-260,0,180,"#232c6c","#ff8c75","#ffc688"));
          clip(picture,()=>{
            fill(circle(-34,-43,127),"#ffda75");
            for(let k=0;k<4;k++)at(-13,10+42*k,0,()=>{
              fill(path("M-244 38Q-129 -78 5 2T258 -29V260H-244Z"),["#4567aa","#273b84","#112053","#181236"][k]);
            });
          });
          fill(stamp(163,239,82),"#302327");
        });
      });
      break;

    case "blueprint":
      body(lin(144,111,768,924,"#228fff","#0853df","#0b288f"),()=>{
        grid(49,"#c0f2ff27");
        stroke(circle(512,512,343),2.5,"#b0ecff88");
        stroke(circle(512,512,233),2,"#b0ecff88");
        const p=stamp(512,512,664);
        stroke(p,8,"#edffff");
        for(const u of [220,804])for(const v of [270,754]){
          fill(rect(u-44,v-2,88,4),"#edffff");fill(rect(u-2,v-44,4,88),"#edffff");
        }
      });
      break;
    case "noice":
      body(rad(192,117,1037,"#ffcefb","#f974bb","#c32272"),()=>{
        at(502,502,-.22,()=>{
          const face=path();
          for(let i=0;i<12;i++){
            const a=tau*i/12;const r=236;
            const x=Math.cos(a)*r,y=Math.sin(a)*r;
            face.moveTo(x+105,y); face.arc(x,y,105,0,tau);
          }
          face.moveTo(249,0);face.arc(0,0,249,0,tau);
          group(()=>{
            c.shadowColor="#800041a0"; c.shadowBlur=32;c.shadowOffsetY=24;
            c.fillStyle="#b84a05";c.translate(0,21);c.fill(face);
          });
          c.fillStyle=rad(-124,-193,516,"#fff998","#ffd239","#fc851c");c.fill(face);
          c.lineCap="round";
          stroke(path("M-136 46 Q-6 227 141 44"),36,"#37152c");
          fill(sparkle(-94,-80,79),"#37152c");fill(sparkle(87,-80,79),"#37152c");
        });
      });
      break;
    case "orbit":
      body(lin(100,100,868,884,"#25364d","#081a31","#101229"),()=>{
        const ice=lin(326,252,651,733,"#d9fafc","#75f1dd","#06869d","#022443");
        at(511,511,-.59,()=>{
          const ring=path();ring.ellipse(0,0,368,105,0,Math.PI,tau);
          stroke(ring,29,"#4dbbc6");
        });
        const planet=circle(512,512,261);
        shadow(planet,ice,0,83,"#62ece64b");
        clip(planet,()=>{
          at(510,475,-.59,()=>{
            for(let k=-8;k<=9;k++)
              stroke(path("M-352 "+k*27+" Q0 "+(k*27+140)+" 361 "+k*27),9+k*.5,"#e5fff631");
          });
        });
        at(511,511,-.59,()=>{
          const ring=path();ring.ellipse(0,0,368,105,0,0,Math.PI);
          stroke(ring,29,"#fff3c8");
        });
        fill(sparkle(278,286,68),"#fff3c8");fill(sparkle(722,749,45),"#fff3c8");
      });
      break;
    case "mono":
      body(lin(160,144,751,830,"#fffef9","#e5e1d8","#aba8a3"),()=>{
        shadow(circle(512,512,330),"#191a1b",14,19,"#40393177");
        for(let i=0;i<8;i++)at(512,512,i*tau/8,()=>{
          fill(path("M-106 -116L261 -116Q174 -296 7 -285L-106 -116Z"),lin(12,-293,81,-118,"#f3f3ee","#a5a4a0","#555354"));
        });
        fill(stamp(512,512,148),"#efebe5");
      });
      break;
    default: throw Error("Missing artwork for "+id);
  }
  // Fine monochrome stipple keeps smooth glazes and foil legible at large sizes.
  const pixels=c.getImageData(0,0,size,size);
  let seed=888;
  for(let i=0;i<pixels.data.length;i+=4){
    seed=Math.imul(1664525,seed)+1013904223>>>0;
    if(pixels.data[i+3]!==255)continue;
    const n=((seed>>>28)-7.5)*(id === "edgeprint" ? .56 : .25);
    for(let k=i;k<i+3;k++)pixels.data[k]+=n;
  }
  c.putImageData(pixels,0,0);
  function encode(px){
    const target=document.createElement("canvas");
    target.width=target.height=px;
    const g=target.getContext("2d");
    g.imageSmoothingQuality="high";
    g.drawImage(canvas,0,0,px,px);
    return target.toDataURL().split(",")[1];
  }
  return [encode(1024),encode(192)];
}
const root=resolve(import.meta.dirname,"..");
const native=join(root,"src-tauri/app-icons"), thumbs=join(root,"public/app-icons");
mkdirSync(native,{recursive:true}); mkdirSync(thumbs,{recursive:true});
const browser=await chromium.launch();
try {
  const page=await browser.newPage();
  for(const {id} of catalog){
    const [original,preview]=await page.evaluate(draw,{id,mark:outlines.mark});
    writeFileSync(join(native,id+".png"),Buffer.from(original,"base64"));
    writeFileSync(join(thumbs,id+".png"),Buffer.from(preview,"base64"));
  }
  if(process.argv[2]){
    const sheet=await page.evaluate(async entries=>{
      const board=document.createElement("canvas");board.width=1440;board.height=1170;
      const ctx=board.getContext("2d");ctx.fillStyle="#16161a";ctx.fillRect(0,0,1440,1170);
      ctx.fillStyle="#f8f3ec";ctx.font="600 41px system-ui";ctx.fillText("Silvergrain",70,82);
      ctx.font="400 23px system-ui";ctx.fillStyle="#b5b0aa";ctx.textAlign="right";ctx.fillText("Mac  /  App icons",1370,80);
      ctx.textAlign="center";
      for(const [i,{name,url}] of entries.entries()){
        const img=new Image();img.src=url;await img.decode();
        const x=220+(i%4)*332,y=119+Math.floor(i/4)*335;
        ctx.drawImage(img,x-136,y,272,272);
        ctx.fillStyle="#f3eee7";ctx.font="500 24px system-ui";ctx.fillText(name,x,y+293);
      }
      return board.toDataURL().split(",")[1];
    },catalog.map(({name,id})=>({name,url:"data:image/png;base64,"+readFileSync(join(native,id+".png")).toString("base64")})));
    writeFileSync(process.argv[2],Buffer.from(sheet,"base64"));
  }
} finally { await browser.close(); }

const source=join(root,"src-tauri/icon-source.png");
copyFileSync(join(native,catalog[0].id+".png"),source);
const scratch=mkdtempSync(join(tmpdir(),"silvergrain-icons-"));
try {
  execFileSync(process.execPath,[join(root,"node_modules/@tauri-apps/cli/tauri.js"),"icon",source,"-o",scratch]);
  const dest=join(root,"src-tauri/icons");
  for(const name of readdirSync(dest)){
    if(/\.(png|icns|ico)$/.test(name))copyFileSync(join(scratch,name),join(dest,name));
  }
} finally {rmSync(scratch,{recursive:true,force:true});}
