// Offline photo trials. Run from the project root on a Metal Mac with pnpm and Cargo installed.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next"))("sharp");
const dir = process.argv[2] || mkdtempSync(join(tmpdir(),"silvergrain-photos-"));
mkdirSync(dir,{recursive:true});
console.log("Results",dir);
const write = (path,value) => writeFileSync(join(dir,path),JSON.stringify(value));
const photos = [["Firebird","public/demo.jpg"],["Blue hour","public/samples/blue-hour.png"],["Aurora","public/samples/aurora.jpg"]];
writeFileSync(join(dir,"native-fixture.cube"),readFileSync("public/parity/native-fixture.cube"));
const browser = await chromium.launch({args:["--use-angle=metal"]});
let frameDir;
const server = createServer((req,res) => {
  try {
    const url=req.url;
    if(url==="/native-fixture.cube") return res.end(readFileSync(join(dir,"native-fixture.cube")));
    if(url==="/") {res.setHeader("Content-Type","text/html");return res.end("<!doctype html><title>Photo QA</title>");}
    if(/^\/engine\/[\w.-]+\.wgsl$/.test(url)) return res.end(readFileSync("public"+url));
    if(/^\/source[0-2]\.png$/.test(url)) {res.setHeader("Content-Type","image/png");return res.end(readFileSync(join(dir,url.slice(1))));}
    if(/^\/frames\/\d+(,\d+){0,31}$/.test(url)) return res.end(Buffer.concat(url.slice(8).split(",").map(i=>readFileSync(join(frameDir,i+".rgba")))));
    res.writeHead(404).end();
  }catch(e){console.error(e);res.writeHead(500).end();}
});
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
try {
  const page=await browser.newPage();
  page.on("pageerror", e=>console.error(e));
  page.on("console", msg=>{if(msg.type()==="error")console.error(msg.text().slice(0,500));});
  await page.goto("http://127.0.0.1:"+server.address().port);
  const bundle=await build({entryPoints:["scripts/photo-trials.js"],write:false,bundle:true,platform:"browser",define:{"process.env.NODE_ENV":'"production"'}});
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const {rows,cases,glyphs,controls,effects}=await page.evaluate(()=>window.catalogue());
  const selected=rows.filter(r=>!process.env.PHOTO_FILTER||new RegExp(process.env.PHOTO_FILTER).test(r.id));
  const ids=[...new Set([0,...selected.flatMap(r=>r.refs)])].sort((a,b)=>a-b);
  if(ids.length<2)throw Error("No cases");
  const atlas=Object.create(null);
  for(const [glyph,bytes] of Object.entries(glyphs)){
    const path="font-"+Object.keys(atlas).length+".r8";
    writeFileSync(join(dir,path),Buffer.from(bytes));atlas[glyph]=path;
  }
  write("atlas.json",atlas);
  write("cases.json",Object.fromEntries(ids.map(id=>[id,cases[id]])));
  const report={controls,effects,rows:selected,photos:[]};
  console.log({controls,effects,rows:selected.length,frames:ids.length});
  write("index.json",report);
  const bin="crates/etch-core/target/release/examples/parity_cases";
  {
    const result=spawnSync(process.env.CARGO||"cargo",["build","--release","--manifest-path","crates/etch-core/Cargo.toml","--example","parity_cases"],{stdio:"inherit"});
    if(result.status!==0)throw Error("Build failed");
  }
  const edge=Number(process.env.PHOTO_EDGE||288);
  const sources=await Promise.all(photos.map(async ([,path],n)=>{
    const source=join(dir,"source"+n+".png");
    const {width,height}=await sharp(path).resize(edge,edge,{fit:"inside",withoutEnlargement:true}).ensureAlpha().png().toFile(source);
    return {source,width,height};
  }));
  for(const [n,[name]] of photos.entries()){
    const {source,width,height}=sources[n];
    const overlay=(n+photos.length-1)%photos.length;
    frameDir=join(dir,"native"+n);
    const dest=join(dir,"proof"+n);
    mkdirSync(dest,{recursive:true});
    {
      const result=spawnSync(bin,["render",source,join(dir,"cases.json"),frameDir,join(dir,"atlas.json"),sources[overlay].source],{stdio:"inherit"});
      if(result.status!==0)throw Error("Metal failed");
    }
    const read=id=>readFileSync(join(frameDir,id+".rgba"));
    const metrics={};
    for(const row of selected){
      const first=read(row.refs[0]);
      metrics[row.id]=row.refs.map(id=>{
        const p=read(id);
        if(p.length!==width*height*4)throw Error("Size "+row.id);
        let sum=0,peak=0,black=0,white=0,lum=0,v=0;
        for(let i=0;i<p.length;i+=4){
          if(p[i+3]===0)continue;
          v++;
          const y=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2];
          lum+=y;if(y<2)black++;if(y>253)white++;
          for(let k=i;k<i+3;k++){
            const d=Math.abs(p[k]-first[k]);
            sum+=d;peak=Math.max(peak,d);
          }
        }
        return {mean:sum/(3*v),peak,black:black/v,white:white/v,luma:lum/v};
      });
    }
    const photo={name,width,height,metrics,frames:{}};
    report.photos.push(photo);
    write("index.json",report);
    console.log(name,width,height,"Web render");
    await page.evaluate(([n,m])=>window.startPhoto("/source"+n+".png","/source"+m+".png"),[n,overlay]);
    // Bound the transfer in bytes. Sixteen original-size Firebird RGBA
    // readbacks would otherwise be 320 MB before browser copies.
    const batchSize=Math.max(1,Math.min(16,Math.floor(32*1024*1024/(width*height*4))));
    for(let i=0;i<ids.length;i+=batchSize){
      const batch=ids.slice(i,i+batchSize);
      const results=await page.evaluate(ids=>window.auditBatch(ids),batch);
      for(const {id,image,...result} of results){
        writeFileSync(join(dest,id+".webp"),Buffer.from(image,"base64"));
        photo.frames[id]=result;
      }
      if(i%(16*batchSize)===0){console.log(name,i);write("index.json",report);}
    }
    await page.evaluate(()=>window.endPhoto());
    write("index.json",report);
    const issues=Object.entries(photo.frames).filter(([,f])=>f.gl.mean>1||f.gpu?.mean>1);
    console.log(name,"above 1 level mean error",issues.length,"no WebGPU",Object.values(photo.frames).filter(f=>!f.gpu).length);
  }
} finally {
  await browser.close();
  server.close();
}
