// Live Canvas → decoded file, using the real ImagePlane and export codec.
// Use a crop that fits at exactly 1/2 or 1/4 scale. An independent box
// average then compares the same footprint in each image, pixel by pixel.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium, webkit } from "@playwright/test";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const destination = process.argv[2];
if (destination) mkdirSync(destination, {recursive:true});
const samples = [
  { name:"Firebird", path:"/demo.jpg", frame:[400,500], sub:[1440,1800], factor:4 },
  { name:"Firebird zoom", path:"/demo.jpg", frame:[400,500], sub:[1440,1800], factor:2, zoom:2 },
  { name:"Blue hour", path:"/samples/blue-hour.png", frame:[200,200], sub:[360,240], factor:2 },
  { name:"Aurora", path:"/samples/aurora.jpg", frame:[280,240], sub:[504,332], factor:2 },
];

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader:"tsx", contents:`
    import React from "react";
    import { createRoot } from "react-dom/client";
    import { Canvas } from "@react-three/fiber";
    import ImagePlane from "./app/components/ImagePlane";
    import { loadImageTexture } from "./app/editor/render/sourceTexture";
    import { ExportEngine } from "./app/editor/render/ExportEngine";
    import { DEFAULT_SETTINGS } from "./app/editor/pageTypes";
    import { createEffect } from "./app/editor/effects/settings";
    import { STUDIO_LOOKS, createLookLayers } from "./app/editor/effects/studioLooks";
    const host=document.querySelector("main"), root=createRoot(host);
    const engine=new ExportEngine();
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const wait=async(pred)=>{
      const deadline=performance.now()+45000;
      while(!pred()){
        if(performance.now()>deadline) throw Error("Preview timeout "+JSON.stringify(host.querySelector("canvas")?.dataset));
        await tick();
      }
      await tick();await tick();
    };
    window.run=async(sample,backend,save)=>{
      const {path,frame:[width,height],sub:[w,h],factor}=sample;
      host.style.width=width+"px";host.style.height=height+"px";
      const tex=await loadImageTexture(path);
      const crop={width:w/tex.image.width,height:h/tex.image.height};
      crop.x=(1-crop.width)*.38;crop.y=(1-crop.height)*.64;
      const view=sample.zoom?{zoom:sample.zoom,cx:.55,cy:.46}:undefined;
      const W=w/factor/(sample.zoom||1),H=h/factor/(sample.zoom||1);
      const left=Math.round(w*(view?.cx??.5)-W*factor/2),top=Math.round(h*(view?.cy??.5)-H*factor/2);
      const snap=document.createElement("canvas");snap.width=W;snap.height=H;
      const sc=snap.getContext("2d",{willReadFrequently:true});
      const getCanvas=()=>host.querySelector("canvas");
      const shot=()=>{
        const canvas=getCanvas();
        sc.clearRect(0,0,W,H);
        sc.drawImage(canvas,(width-W)/2,(height-H)/2,W,H,0,0,W,H);
        return sc.getImageData(0,0,W,H);
      };
      const measurements=[];
      const cases={
        tone:{brightness:.6,contrast:.38,temperature:22,highlights:-.5,shadows:.47},
        detail:{structure:.81,sharpness:.72,noiseReduction:.25},
        film:{filmEmulation:"kodak_portra_400",grain:.48,bloom:.44,halation:.46},
        grain:{creativeEffects:[{...createEffect("film-grain"),size:26}]},
        mosaic:{creativeEffects:[{...createEffect("mosaic"),size:13}]},
        golden:{creativeEffects:createLookLayers(STUDIO_LOOKS.find(l=>l.id==="classic-golden-hour"))},
      };
      for (const [name,patch] of Object.entries(cases)){
        console.info(sample.name,backend,name);
        const settings={...DEFAULT_SETTINGS,crop,...patch};
        const draw=(mode,s=settings)=>root.render(<Canvas dpr={1} frameloop="demand" gl={{preserveDrawingBuffer:true}} camera={{position:[0,0,5],fov:50}}>
            <React.Suspense fallback={null}><ImagePlane imageUrl={path} settings={s} view={view} performanceMode={mode}/></React.Suspense>
          </Canvas>);
        const clear=()=>getCanvas()?.removeAttribute("data-preview-resolution");
        clear();draw("draft");
        await wait(()=>view ? getCanvas()?.dataset.previewResolution==="inspect" : getCanvas()?.dataset.previewResolution==="fit" && getCanvas().dataset.previewEngine===backend);
        const quick=shot();
        clear();
        // Interrupt a pending high-quality render with a new edit.
        draw("quality",{...settings,brightness:-1.5});
        await tick();await tick();
        draw("balanced");
        await wait(()=>getCanvas()?.dataset.previewResolution==="source");
        const settled=shot();
        let actual="";
        const blob=await engine.exportImage(tex,settings,{format:"image/png",quality:1,onRenderer:x=>actual=x});
        if(actual!==backend || getCanvas().dataset.previewEngine!==backend)throw Error("Unexpected fallback "+actual);
        const bitmap=await createImageBitmap(blob);
        if(bitmap.width!==w||bitmap.height!==h)throw Error("Unexpected crop");
        const full=document.createElement("canvas"); full.width=w;full.height=h;
        const fc=full.getContext("2d");fc.drawImage(bitmap,0,0);bitmap.close();
        const data=fc.getImageData(0,0,w,h).data;
        const decoded=sc.createImageData(W,H);
        full.width=full.height=1;
        for(let y=0;y<H;y++) for(let x=0;x<W;x++){
          const dest=4*(y*W+x);
          for(let k=0;k<3;k++){
            let sum=0;
            for(let v=0;v<factor;v++)for(let u=0;u<factor;u++)sum+=data[4*((top+y*factor+v)*w+left+x*factor+u)+k];
            decoded.data[dest+k]=Math.round(sum/(factor*factor));
          }
          decoded.data[dest+3]=255;
        }
        const measure=image=>{
          let peak=0,sum=0,count=0,tail=0;
          for(let i=0;i<image.data.length;i++){
            if(i%4===3)continue;
            const d=Math.abs(image.data[i]-decoded.data[i]);
            sum+=d;peak=Math.max(peak,d);count++;if(d>4)tail++;
          }
          return {mean:sum/count,peak,outside:tail/count};
        };
        const row={photo:sample.name,backend,name,draft:measure(quick),settled:measure(settled)};
        if(save){
          const sheet=document.createElement("canvas");sheet.width=W*3;sheet.height=H;
          const ctx=sheet.getContext("2d");[quick,settled,decoded].forEach((s,i)=>ctx.putImageData(s,i*W,0));
          row.png=sheet.toDataURL("image/png").split(",")[1];
        }
        measurements.push(row);
      }
      tex.dispose();
      return measurements;
    };`},
  bundle:true,write:false,platform:"browser",format:"esm",jsx:"automatic",
  define:{"process.env.NODE_ENV":'"production"'},
});
const report=[];
for(const type of (process.env.WEBKIT ? [webkit] : [chromium])){
  const browser=await type.launch(type===chromium?{args:["--use-angle=metal"]}:{});
  try {
    for(const backend of ["webgpu","webgl"]){
      if(process.env.BACKEND && process.env.BACKEND!==backend)continue;
      const page=await browser.newPage();
      const errors=[];
      page.on("pageerror",e=>{console.error(e.message.slice(0,200));errors.push(e.message)});
      page.on("console",m=>{if(m.type()==="info")console.log("Checking",m.text());if(m.type()==="error")console.error(m.text().slice(0,220))});
      if(backend==="webgl")await page.addInitScript(()=>Object.defineProperty(navigator,"gpu",{value:undefined}));
      await page.route("**/*",route=>{
        const {pathname,origin}=new URL(route.request().url());
        if(origin!=="http://localhost")return route.abort();
        if(pathname==="/")return route.fulfill({contentType:"text/html",body:'<!doctype html><main></main><script type="module" src="/run.js"></script>'});
        if(pathname==="/run.js")return route.fulfill({contentType:"text/javascript",body:bundle.outputFiles[0].text});
        if(pathname==="/squoosh_png_bg.wasm")return route.fulfill({contentType:"application/wasm",path:"node_modules/@jsquash/png/codec/pkg/squoosh_png_bg.wasm"});
        if(/^\/engine\/[\w.-]+\.wgsl$/.test(pathname)||samples.some(s=>s.path===pathname))return route.fulfill({path:"public"+pathname});
        return route.abort();
      });
      for(const sample of samples) {
        if(process.env.SAMPLE && process.env.SAMPLE!==sample.name)continue;
        await page.goto("http://localhost/");
        await page.waitForFunction(()=>window.run!==undefined);
        const rows=await page.evaluate(([sample,backend,save])=>window.run(sample,backend,save),[sample,backend,!!destination]);
        for(const {png,...row} of rows){
          console.log(type.name(),sample.name,backend,row.name,row.draft.mean.toFixed(3),row.settled.mean.toFixed(3),row.settled.peak,row.settled.outside.toFixed(4));
          if(destination&&png)writeFileSync(join(destination,[type.name(),sample.name,backend,row.name].join("-")+".png"),Buffer.from(png,"base64"));
          report.push(row);
        }
        if(destination)writeFileSync(join(destination,type.name()+".json"),JSON.stringify(report,null,2));
      }
      await page.close();
      assert.deepEqual(errors,[]);
    }
  }finally{await browser.close()}
}
assert.ok(report.length);
for(const {photo,backend,name,settled} of report){
  assert.ok(settled.mean<.5 && settled.peak<=1,[photo,backend,name,JSON.stringify(settled)].join(" "));
}
