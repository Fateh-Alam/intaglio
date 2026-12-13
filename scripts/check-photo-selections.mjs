// Extra input checks for the shared selection editor, separate from the GPU
// checks of saved masks. The depth map is a synthetic ramp, not camera depth.
import { build } from "esbuild";
import { createRequire } from "node:module";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const sharp = createRequire(require.resolve("next"))("sharp");
const {outputFiles} = await build({ entryPoints:["app/lib/selection.ts"], bundle:true, format:"esm", write:false });
const {connectedObject, encodeMap, selectionPixels} = await import("data:text/javascript;base64," +
  Buffer.from(outputFiles[0].text).toString("base64"));
const dir = await mkdtemp(join(tmpdir(), "silvergrain-selections-"));
console.log(dir);
const changes = new Set();
const records = [];
const inputs = [
  ["Firebird","public/demo.jpg",.58,.65,.76,.36],
  ["Blue hour","public/samples/blue-hour.png",.42,.36,.65,.58],
  ["Aurora","public/samples/aurora.jpg",.5,.77,.7,.27],
];
for (const [name,file,x,y,bx,by] of inputs) {
  const {data, info:{width, height}} = await sharp(file).resize(320,320,{fit:"inside"}).ensureAlpha().raw()
    .toBuffer({resolveWithObject:true});
  const raw={width,height,channels:4};
  const photo={width,height,data:new Uint8ClampedArray(data)};
  const seed = [{x,y,remove:false}];
  const both = [...seed,{x:bx,y:by,remove:true}];
  const offset = (u,v) => Math.floor(v*height)*width + Math.floor(u*width);
  const object = (tolerance=22, snap=.55, hair=0, seeds=both) => {
    const result = connectedObject(photo,seeds,tolerance,snap,hair);
    assert.equal(result[offset(x,y)],255);
    if(seeds.length===2) assert.equal(result[offset(bx,by)],0);
    return result;
  };
  const gradient=Uint8Array.from({length:width*height},(_,i) => Math.round(255*(i%width)/(width-1)));
  const selection = {width,height,kind:"depth",angle:0,data:encodeMap(gradient),low:.3,high:.7,falloff:.05,invert:false};
  const depth = patch => selectionPixels({...selection,...patch},width,height).filter((_,i)=>i%4===3);
  if (name === "Firebird") {
    // Sample two regions wholly inside the road and bodywork. These boxes
    // test stroke recovery on this photo. They are not an object annotation.
    const coverage = (mask, low, high) => {
      let selected=0, count=0;
      for(let y=Math.ceil(height*low);y<height*high;y++){
        for(let x=Math.ceil(width*.22);x<width*.92;x++) {
          selected+=mask[y*width+x]/255;
          count++;
        }
      }
      return selected/count;
    };
    const stroke = Array.from({length:25},(_,i)=>({x:.04+i*.038,y:.85,remove:true}));
    const high = object(65,.2,0,seed);
    const fixed = object(65,.2,0,[...both,...stroke]);
    const edge = object(22,.88,.35,[...both,...stroke]);
    const stats = [high,fixed,edge].map(mask=>({
      road:coverage(mask,.82,.96), body:coverage(mask,.47,.65)
    }));
    assert.ok(stats[2].body > .90 && stats[2].road < .02);
    assert.ok(stats[1].road < stats[0].road);
    console.log("Firebird ROI",stats);
    await writeFile(join(dir,"road.json"),JSON.stringify(stats,null,2));
    const layers=[];
    for (const [i,mask] of [high,fixed,edge].entries()) {
      const overlay=Buffer.from(data);
      for(const [p,v] of mask.entries()){
        const a=.52*v/255;
        for(let c=0;c<3;c++)overlay[p*4+c]=Math.round(data[p*4+c]*(1-a)+(c===0?255:0)*a);
      }
      const label = ["Tolerance 65%","Add background stroke","Tolerance 22% · snap 88%"][i];
      const text = '<svg width="'+width+'" height="30"><text x="5" y="20" font-size="14" font-family="Helvetica" fill="#eee">'+label+'</text></svg>';
      layers.push({input:Buffer.from(text),top:0,left:i*(width+3)}, {input:await sharp(overlay,{raw}).png().toBuffer(),top:32,left:i*(width+3)});
    }
    await sharp({create:{width:3*(width+3),height:height+32,channels:3,background:"#141415"}}).composite(layers)
      .png().toFile(join(dir,"Road.png"));
  }
  const objectBase = object(65,.2);
  const depthBase = depth({});
  const inverted = depth({invert:true});
  assert.ok(depthBase.every((v,i)=>Math.abs(v+inverted[i]-255)<=1));
  const rows = [
    ["Foreground",new Uint8Array(width*height),object(65,.2,0,seed)],
    ["Background",object(65,.2,0,seed),objectBase],
    ["Tolerance",object(7),object(46)],
    ["Edge snapping",object(36,0),object(36,.99)],
    ["Refine hair",object(),object(22,.55,1)],
    ["Lower depth",depthBase,depth({low:.6})],
    ["Upper depth",depthBase,depth({high:.4})],
    ["Depth falloff",depthBase,depth({falloff:.3})],
    ["Invert selection",depthBase,inverted],
  ];
  const layers=[];
  const w=Math.round(width*.65), h=Math.round(height*.65);
  for (const [r,[label,before,after]] of rows.entries()) {
    const count=after.reduce((n,v,i) => n+Number(v!==before[i]),0);
    if (count) changes.add(label);
    records.push({name,label,count,pixels:width*height});
    const left=(r%3)*(2*w+12),top=Math.floor(r/3)*(h+40);
    const caption='<svg width="'+(2*w)+'" height="25"><text x="1" y="17" font-size="13" font-family="Helvetica" fill="#eee">'+label+'</text></svg>';
    layers.push({input:Buffer.from(caption),left,top});
    for(const [k,mask] of [before,after].entries()){
      const overlay=Buffer.from(data);
      for (const [i,coverage] of mask.entries()) {
        const a=.52*coverage/255;
        for(let j=0;j<3;j++) overlay[4*i+j]=Math.round(data[4*i+j]*(1-a)+(j===0?255:0)*a);
      }
      const input=await sharp(overlay,{raw}).resize(w,h).png().toBuffer();
      layers.push({input,top:top+26,left:left+k*(w+2)});
    }
  }
  await sharp({create:{width:3*(2*w+12),height:3*(h+40),channels:3,background:"#141415"}}).composite(layers)
    .png().toFile(join(dir,name+".png"));
}
await writeFile(join(dir,"measurements.json"),JSON.stringify(records,null,2));
console.log("Mask comparisons",records.length,"responding controls",changes.size);
assert.equal(changes.size,9);
