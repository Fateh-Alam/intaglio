// Build one-at-a-time trials from the actual editor catalogue. Dependent
// controls keep their parent enabled. Identical settings share one render.
import { auditControls } from "../app/engine-audit/auditControls";
import { EFFECTS } from "../app/editor/effects/catalog";
import { createEffect, DITHER_PALETTES, DITHER_METHODS, normalizeCreativeEffects } from "../app/editor/effects/settings";
import { STUDIO_LOOKS, createLookLayers } from "../app/editor/effects/studioLooks";
import { DEFAULT_SETTINGS } from "../app/editor/pageTypes";
import { PHOTO_FAMILIES, withStyle } from "../app/editor/effects/photography";
import { EXPOSURE_BLENDS, DEFAULT_STOCK } from "../app/editor/studio/model";
import { PLATE_NEUTRAL } from "../app/editor/render/plateParams";
import { PRESETS } from "../app/lib/presets";
import { applyRecipe } from "../app/lib/recipeEngine";
import fixtures from "../app/native-parity/cases.json";
import { glyphAtlasPixels } from "../app/editor/render/creative/glyphAtlas";
import { webDevelop } from "../app/editor/render/webDevelop";
import { prepareExposure, exposureTexture } from "../app/editor/studio/exposureAsset";
import { loadImageTexture } from "../app/editor/render/sourceTexture";
import { IntaglioRenderer } from "../app/editor/render/IntaglioRenderer";
import { parseCubeLUT } from "../app/utils/lutParser";
import { nativeGradeNodes, nativeGradePath } from "../app/editor/render/nativeGrade";
import * as THREE from "three";

const controls = auditControls();
const cases = {}, rows = [], glyphs = {}, seen = new Map();
function register(patch) {
  const p = {};
  for (const [key, value] of Object.entries(patch)) {
    if (JSON.stringify(value) !== JSON.stringify(DEFAULT_SETTINGS[key])) p[key] = value;
  }
  const hash = JSON.stringify(p);
  if (seen.has(hash)) return seen.get(hash);
  const index = seen.size;
  seen.set(hash, index);
  if (p.customNodes) p.gradeNodes = nativeGradeNodes({...DEFAULT_SETTINGS,...p},nativeGradePath(gradeGraph(p.customNodes)));
  cases[index] = p;
  for (const fx of p.creativeEffects ?? []) {
    if (fx.glyphs && !Object.hasOwn(glyphs, fx.glyphs)) glyphs[fx.glyphs] = Array.from(glyphAtlasPixels(fx.glyphs));
  }
  return index;
}
register({});
function add(group, id, label, values, patch) {
  rows.push({ group, id, label, values, refs: values.map(v => register(patch(v))) });
}
function pair(group, id, label, before, after) {
  add(group, id, label, ["reference","adjusted"], v => v === "reference" ? before : after);
}
const local = (params) => ({
  masks: fixtures["local-radial"].masks,
  adjustmentLayers: [{ ...fixtures["local-radial"].adjustmentLayers[0], params, opacity: 1 }],
});
for (const c of controls) {
  const { min, initial, max, id } = c;
  const values = [initial];
  const span = max - min;
  if (initial === min || initial === max) values.push(min + span * .43);
  else values.push(min);
  values.push(initial === max ? min : max);
  if (id.endsWith(".angle") || id.endsWith(".phase") || id.endsWith(".h")) values.push(min + .29 * span);
  add(c.group, id, c.label, [...new Set(values)], c.patch);
}
for (const def of EFFECTS) {
  const fx = createEffect(def.id,"audit");
  const option = (key, label, value) => pair("Effect options", "opt."+def.id+"."+key, def.name+" · "+label,
    {creativeEffects:[fx]}, {creativeEffects:[{...fx,[key]:value}]});
  if (def.colors) {
    const slots = def.colorSlots ?? { shadow:"Color 1", light:"Color 2" };
    if (slots.shadow) option("shadow",slots.shadow,"#9e284f");
    if (slots.light) option("light",slots.light,"#47dfbe");
  }
  if (def.glyphs) option("glyphs","Glyphs","@X.)  ");
  if (def.palette || (def.glyphs && !["studio-frame","stamp-ink"].includes(def.id))) option("invert","Invert",true);
  const region = local({});
  pair("Masked effects","mask."+def.id,def.name,{},{
    ...region,creativeEffects:[{...fx,maskPlateId:region.adjustmentLayers[0].id}],
  });
}
const raster = createEffect("dither","audit");
for (const [dither,label] of Object.entries(DITHER_METHODS))
  pair("Dither methods","dither."+dither,label,{}, {creativeEffects:[{...raster,dither}]});
for (const [palette,{name}] of Object.entries(DITHER_PALETTES))
  pair("Palettes","palette."+palette,name,{}, {creativeEffects:[{...raster,palette,customPalette:["#112735","#debb8a","#fffff2"]}]});
for(const look of STUDIO_LOOKS) pair("Studio looks","look."+look.id,look.name,{}, {
  creativeEffects:createLookLayers(look).map((layer,i)=>({...layer,id:"audit"+i})),
});
for(const recipe of PRESETS) add("Recipes","recipe."+recipe.id,recipe.name,
  [0,.25,.49,.5,.51,.75,1],v=>applyRecipe(DEFAULT_SETTINGS,recipe,v));
for(const c of controls) {
  if (Object.keys(c.patch(c.initial)).every(k=>k in PLATE_NEUTRAL))
    pair("Local controls","local."+c.id,c.label,local(c.patch(c.initial)),local(c.patch(c.initial===c.max?c.min:c.min+.79*(c.max-c.min))));
}
for(const [name,fixture] of Object.entries(fixtures)) {
  if ((!name.startsWith("local-") && !["object-intersect","depth-light","masked-studio","inverting-curve"].includes(name)) || fixture.crop) continue;
  pair("Masks and curves","probe."+name,name,{},fixture.creativeEffects?{...fixture,creativeEffects:normalizeCreativeEffects(fixture.creativeEffects)}:fixture);
}
for (const channel of Object.keys(DEFAULT_SETTINGS.curvePoints)) {
  pair("Masks and curves","curve."+channel,channel,{},{
    curvePoints:{...DEFAULT_SETTINGS.curvePoints,[channel]:fixtures["tone-curve"].curvePoints.master},
  });
}
for (const [key,base,value] of [
  ["filmBorder",{},true], ["protectHighlights",{brightness:2},true],
  ["safeSkinEnabled",{hslOrangeSat:.75},true], ["filmToeLength",{filmToeStrength:.7},.55],
  ["filmShoulderLength",{filmShoulderStrength:.7},.52], ["lightCurve",{curvePoints:fixtures["tone-curve"].curvePoints},true],
  ...["R","G","B"].map(x=>["godLightColor"+x,{godLightStrength:.75},.1]),
]) pair("Develop options","extra."+key,key,base,{...base,[key]:value});
for(const [key,value] of Object.entries({shadowGrain:.1,highlightGrain:.94,haloColor:"#22ff77",exposureShift:.6})){
  const base={filmStock:DEFAULT_STOCK,halation:.6,grain:.18};
  pair("Stock builder","stock."+key,key,base,{...base,filmStock:{...DEFAULT_STOCK,[key]:value}});
}
const second = {assetId:"parity",name:"Overlay",x:.08,y:-.07,angle:9,scale:1.25,opacity:.7,blend:"screen",luminance:.25,feather:.25,maskPlateId:null};
for(const [key,value] of Object.entries({x:.44,y:-.39,scale:.55,angle:-30,opacity:.15,blend:"multiply",luminance:.76,feather:.75})){
  const base={...local({}),secondExposure:second};
  pair("Double Exposure","second."+key,key,base,{...base,secondExposure:{...second,[key]:value}});
}
const whole = {...local({}),secondExposure:{...second,luminance:null}};
pair("Double Exposure","second.normal","Normal",whole,{...whole,secondExposure:{...whole.secondExposure,blend:"normal"}});
pair("Double Exposure","second.light","Luminance mask",whole,{...whole,secondExposure:second});
pair("Double Exposure","second.maskPlateId","Local mask",whole,{...whole,secondExposure:{...whole.secondExposure,maskPlateId:whole.adjustmentLayers[0].id}});

// Vary selection geometry with a visible, fixed local grade.
for (const [kind, controls] of Object.entries({
  radial: { radiusX: .53, radiusY: .42, angle: 100, feather: .95, invert: true, center: {x:.63,y:.68} },
  linear: { start: {x:.16,y:.6}, end: {x:.96,y:.78}, invert: true },
  luminance: { target: .2, range: .44, feather: .4 },
  color: { targetHue: .2, hueWidth: .36, targetChroma: .18, chromaRange: .24 },
  brush: { size: .24, feather: .95, flow: .3, opacity: .3, mode: "erase" }
})) {
  for (const [key,value] of Object.entries(controls)) {
    const base = structuredClone(fixtures["local-"+kind]);
    if (kind === "color" && key==="chromaRange") base.masks[0].params.targetChroma=.2;
    const changed = structuredClone(base);
    const params = changed.masks[0].params;
    if (kind === "brush") params.strokes[0][key] = value;
    else params[key] = value;
    pair("Mask controls","area."+kind+"."+key,kind+" · "+key,base,changed);
  }
}
const region = fixtures["local-radial"];
add("Mask controls","area.opacity","Mask opacity",[0,.35,1], opacity => ({
  ...region, masks:[{...region.masks[0],opacity}]
}));
add("Mask controls","area.layer","Layer opacity",[0,.35,1], opacity => ({
  ...region, adjustmentLayers:[{...region.adjustmentLayers[0],opacity}]
}));
add("Mask controls","area.blend","Combine masks",["ADD","INTERSECT","SUBTRACT"], blendMode => ({
  masks:[...region.masks, {...fixtures["local-linear"].masks[0],blendMode}],
  adjustmentLayers:[{...region.adjustmentLayers[0],maskIds:["r","l"]}]
}));
add("Color grading","cube.strength","LUT strength",[0,.25,.5,.75,1],lutStrength=>({
  lutFile:"native-fixture.cube",lutStrength
}));
pair("Color grading","cube.order","LUT after grading",fixtures["lut"],fixtures["lut-after-grade"]);
for(const blend of ["layer","parallel"]) {
  const grade = fixtures[blend+"-masked"];
  const at = (opacity,mask) => ({...grade,customNodes:grade.customNodes.map((node,i)=>i!==1?node:{
    ...node,opacity,maskPlateId:mask?"local":undefined
  })});
  add("Grading nodes","node."+blend,blend+" · opacity",[0,.35,.7,1],v=>at(v,true));
  pair("Grading nodes","node."+blend+".masked",blend+" · mask",at(.9,false),at(.9,true));
}
pair("Masks and curves","curve.lifted","Light curve · raised blacks",{},{
  lightCurve:true,curvePoints:{...DEFAULT_SETTINGS.curvePoints,master:[{x:0,y:.1},{x:1,y:1}]}
});
for (const sign of [-1,1]) {
  const wheel = (l) => ({h:0,s:0,l});
  pair("Color grading","wheel.overlap."+sign,sign>0?"Lift shadows · darken midtones":"Lift midtones · darken highlights",{},{
    colorGrading:{shadows:wheel(Math.max(0,sign)),midtones:wheel(-sign),highlights:wheel(Math.min(0,sign)),balance:sign}
  });
}

// The UI offers four discrete sort directions and wider Stock Builder
// ranges than the general control sweep. Append these to keep older IDs.
const sortLayer = createEffect("pixel-sort","audit");
add("Effect options","opt.pixel-sort.direction","Pixel Sort · Direction",[0,180,90,-90],
  angle => ({creativeEffects:[{...sortLayer,angle}]}));
const brightStock = {filmStock:DEFAULT_STOCK,brightness:1.5};
const brightHalo = {...brightStock,halation:.7,halationThreshold:.55};
for (const [key,label,steps,base] of [
  ["grain","Grain amount",[0,.215,.5,1],{filmStock:DEFAULT_STOCK}],
  ["halationRadius","Halation spread",[1,.1,3,4],brightHalo],
  ["filmGamma","Film gamma",[1,.5,1.5,2],{filmStock:DEFAULT_STOCK}],
]) add("Stock builder","stock."+key,label,steps,v=>({...base,[key]:v}));
add("Stock builder","stock.brightHighlightGrain","Highlight grain · bright input",
  [DEFAULT_STOCK.highlightGrain,0,.5,1],highlightGrain=>({
    ...brightStock, grain:.35, filmStock:{...DEFAULT_STOCK,highlightGrain}
  }));
pair("Stock builder","stock.brightHaloColor","Halation color · bright input",brightHalo,
  {...brightHalo,filmStock:{...DEFAULT_STOCK,haloColor:"#22ff77"}});
add("Stock builder","stock.brightHalation","Halation · bright input",[0,.5,1],
  halation=>({...brightHalo,halation}));
add("Optics","bright.bloom","Bloom · bright input",[0,.5,1],
  bloom=>({brightness:1.5,bloomThreshold:.6,bloom}));

// Use the same LUT asset and active exposure in each graph. Change only
// the order or one node's enabled flag, keeping bypassed nodes explicit.
const lutGrade = (order, bypass) => ({
  lutFile:"native-fixture.cube",lutStrength:.8,brightness:.8,
  customNodes:order.map(kind=>({kind,enabled:kind!==bypass})),
});
const serial = ["develop","lut"];
const applied = lutGrade(serial);
pair("Grading nodes","cube.nodeOrder","Develop before LUT vs LUT before Develop",
  applied,lutGrade(["lut","develop"]));
for (const kind of serial) {
  pair("Grading nodes","cube.bypass."+kind,kind==="lut"?"Bypass LUT":"Bypass Develop",
    applied,lutGrade(serial,kind));
}

for (const [key,label,params] of [
  ["protectHighlights","Protect highlights",{brightness:2}],
  ["safeSkinEnabled","Protect skin tones",{hslOrangeSat:.85,hslRedHue:.5}],
]) pair("Local controls","local."+key,label,local({...params,[key]:false}),local({...params,[key]:true}));
const masterShape = fixtures["tone-curve"].curvePoints.master;
for (const channel of Object.keys(DEFAULT_SETTINGS.curvePoints)) {
  pair("Masks and curves","local.curve."+channel,"Masked curve · "+channel,
    local({curvePoints:DEFAULT_SETTINGS.curvePoints}),
    local({curvePoints:{...DEFAULT_SETTINGS.curvePoints,[channel]:masterShape}}));
}
const maskedMaster = {curvePoints:{...DEFAULT_SETTINGS.curvePoints,master:masterShape}};
pair("Masks and curves","local.curve.light","Masked curve · luminosity",
  local({lightCurve:true,curvePoints:DEFAULT_SETTINGS.curvePoints}),
  local({...maskedMaster,lightCurve:true}));
pair("Local controls","local.lightCurve","Masked master · light only",
  local({...maskedMaster,lightCurve:false}),local({...maskedMaster,lightCurve:true}));

const brightGlow = createEffect("glow","audit");
add("Effect options","bright.glow","Glow · bright input",[0,.5,1],
  opacity=>({brightness:1.5,creativeEffects:[{...brightGlow,opacity}]}));

// Compare the new styles and blend options alongside the established
// exposure, luminance and mask checks. Keep the original normal pair.
for (const def of EFFECTS) {
  const family = PHOTO_FAMILIES[def.id];
  if (!family) continue;
  const fx = createEffect(def.id, "audit");
  for (const choice of family.styles) {
    pair("Photo styles", "style."+def.id+"."+choice.name, def.name+" · "+choice.name,
      {creativeEffects:[fx]}, {creativeEffects:[withStyle(fx, choice)]});
  }
}
for (const blend of EXPOSURE_BLENDS) {
  if (blend === "normal") continue;
  pair("Double Exposure", "second."+blend, blend, {}, {secondExposure:{...second,blend,luminance:null}});
}

function gradeGraph(stages) {
  if (!stages) return;
  const order=[{kind:"source"},{kind:"geometry"},...stages,{kind:"display-transform"},{kind:"output"}];
  const nodes=order.map((node,i)=>({id:String(i),name:node.kind,opacity:1,params:{},enabled:true,...node}));
  return {version:2,nodes,outputNodeId:nodes.at(-1).id,
    edges:nodes.slice(1).map((node,i)=>({id:"edge-"+i,sourceNodeId:nodes[i].id,sourcePort:"image",targetNodeId:node.id,targetPort:"image",order:i}))};
}

window.catalogue = () => ({rows,cases,glyphs,controls:controls.length,effects:EFFECTS.length});
window.startPhoto = async (url,overlayUrl) => {
  const texture = await loadImageTexture(url);
  const {width,height}=texture.image;
  await prepareExposure("parity",await (await fetch(overlayUrl)).blob());
  // Production holds the asset for the life of the open document.
  const exposure = exposureTexture("parity");
  const lut = parseCubeLUT(await (await fetch("/native-fixture.cube")).text());
  if(!exposure || !lut) throw Error("Missing trial assets");
  const renderer = new THREE.WebGLRenderer({alpha:true,antialias:false,preserveDrawingBuffer:true});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.setSize(width,height,false);
  const engine = new IntaglioRenderer();
  const read=document.createElement("canvas");
  read.width=width;read.height=height;
  const ctx=read.getContext("2d",{willReadFrequently:true});
  const diff=(a,b)=>{
    let sum=0,peak=0,bad=0;
    for(let i=0;i<a.length;i+=4)for(let j=i;j<i+3;j++){
      const e=Math.abs(a[j]-b[j]);
      sum+=e;peak=Math.max(peak,e);if(e>4)bad++;
    }
    return {mean:sum/(width*height*3),peak,outside:bad/(width*height*3)};
  };
  window.auditBatch=async (ids)=>{
    const bytes=width*height*4;
    const raw=await (await fetch("/frames/"+ids.join(","))).arrayBuffer();
    if(raw.byteLength!==bytes*ids.length)throw Error("Mismatched native frame size");
    const results=[];
    for(const [i,id] of ids.entries()){
      const native=new Uint8ClampedArray(raw,i*bytes,bytes);
      const { customNodes,lutFile,...patch }=cases[id];
      const graph = gradeGraph(customNodes);
      const settings={...DEFAULT_SETTINGS,...patch,lutTexture:lutFile?lut:null};
      engine.render({renderer,sourceTexture:texture,settings,gradeGraph:graph,target:null,width,height});
      if(renderer.getContext().isContextLost())throw Error("WebGL context lost");
      ctx.clearRect(0,0,width,height);
      ctx.drawImage(renderer.domElement,0,0);
      const gl=ctx.getImageData(0,0,width,height).data;
      const web=await webDevelop(texture,settings,{format:"image/png",gradeGraph:graph},width,height);
      const gpu=web?.getContext("2d").getImageData(0,0,width,height).data;
      const preview=document.createElement("canvas");
      preview.width=width*3;preview.height=height;
      const view=preview.getContext("2d");
      view.putImageData(new ImageData(native,width,height),0,0);
      view.drawImage(web??read,width,0);view.drawImage(read,width*2,0);
      const image=preview.toDataURL("image/webp",.86).split(",")[1];
      results.push({id,gl:diff(native,gl),gpu:gpu?diff(native,gpu):null,image});
      if(web)web.width=web.height=1;
      preview.width=preview.height=1;
    }
    return results;
  };
  window.endPhoto=()=>{exposure.dispose();lut.dispose();engine.dispose();texture.dispose();renderer.dispose();renderer.forceContextLoss();};
};
