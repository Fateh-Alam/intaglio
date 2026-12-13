"use client";

import { useEffect, useRef } from "react";
import { linearSrgbToOklab, srgbToLinear } from "../../utils/oklab";
import { ramp } from "./camera";
import { shotSettings } from "./shots";

const width = 320, height = 400, scale = 2;
type Paint = (t:number) => void;

// Lay down two fine inks at print resolution. The masks are sampled at
// preview resolution so only a small alpha plane changes during playback.
function hatch(direction:1|-1) {
  const tile = document.createElement("canvas");
  const pitch = 12*scale;
  tile.width = tile.height = pitch;
  const g = tile.getContext("2d")!;
  g.beginPath();
  for (let n = -1; n <= 1; n++) {
    g.moveTo(0, pitch*n);
    g.lineTo(pitch, pitch*(n+direction));
  }
  g.lineWidth = .72*scale;
  g.strokeStyle = direction > 0 ? "#b4450b" : "#08647d";
  g.stroke();
  g.lineWidth = .4*scale;
  g.strokeStyle = direction > 0 ? "#ffcd46" : "#8ef2ff";
  g.stroke();
  return tile;
}

function prepare(image:HTMLImageElement, out:CanvasRenderingContext2D): Paint | undefined {
  const colour = shotSettings("range", 0).masks?.[0];
  if (colour?.type !== "colorRange") return;
  const { targetHue, hueWidth, targetChroma, chromaRange } = colour.params;
  const field = document.createElement("canvas");
  field.width = width;
  field.height = height;
  const sample = field.getContext("2d", {willReadFrequently:true});
  if (!sample) return;
  sample.drawImage(image, 0, 0, width, height);
  const data = sample.getImageData(0, 0, width, height);
  const rgb = data.data;
  const linear = Float32Array.from({length:256}, (_,n) => srgbToLinear(n/255));
  // Coverage is displayed with a square-root response after intersection.
  // Factor it across the static hue field and a 256-entry lightness table.
  const hueRoot = new Float32Array(width*height);
  const lightness = new Uint8Array(width*height);
  // Mirror the hue distance and chroma gates in MaskBlendPass. The colour
  // selection holds still while the lightness interval narrows around it.
  for (let i=0; i<hueRoot.length; i++) {
    const p = i*4;
    const [l,a,b] = linearSrgbToOklab(linear[rgb[p]],linear[rgb[p+1]],linear[rgb[p+2]]);
    lightness[i] = Math.round(l*255);
    const c = Math.sqrt(a*a+b*b);
    const angle = (1 + Math.atan2(b,a)/(Math.PI*2)) % 1;
    const d = Math.abs(angle-targetHue);
    let coverage = (1-ramp(Math.min(d,1-d),hueWidth*.5,hueWidth)) * ramp(c,.012,.045);
    if (targetChroma>0) coverage *= 1-ramp(Math.abs(c-targetChroma),chromaRange,chromaRange+.04);
    hueRoot[i] = Math.sqrt(coverage);
  }

  const plate = document.createElement("canvas");
  plate.width = out.canvas.width;
  plate.height = out.canvas.height;
  const g = plate.getContext("2d");
  if (!g) return;
  const gold = g.createPattern(hatch(1), "repeat");
  const cyan = g.createPattern(hatch(-1), "repeat");
  if (!gold || !cyan) return;
  const tones = new Float32Array(256);
  const toneRoot = new Float32Array(256);
  // Let the lines die away at the caption edge without moving the
  // actual intersection. Keep the visible plaster texture between marks.
  const edgeAlpha = new Float32Array(width);
  const inkWeight = Float32Array.from({length:width},(_,x)=>66+189*ramp(x/width,.16,.52));

  function ink(fill:CanvasPattern|string, alpha:number) {
    if (!g || !sample || alpha<=0) return;
    sample.putImageData(data,0,0);
    g.globalCompositeOperation = "copy";
    g.drawImage(field,0,0,plate.width,plate.height);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = fill;
    g.fillRect(0,0,plate.width,plate.height);
    out.globalAlpha = alpha;
    out.drawImage(plate,0,0);
  }

  return t => {
    out.clearRect(0,0,plate.width,plate.height);
    const sun = shotSettings("range",t).masks?.[1];
    if (sun?.type !== "luminosity" || t<=.04 || t>=.94) return;
    const { target, range, feather } = sun.params;
    const meet = ramp(t,.54,.74);
    for (let j=0; j<256; j++) {
      tones[j] = 1-ramp(Math.abs(j/255-target),range,range+Math.max(.0001,feather));
      if (meet>0) toneRoot[j] = Math.sqrt(tones[j]);
    }
    // Soften the leading edge of each sheet. One leaves the hue dial
    // towards the left while the second crosses it on the return stroke.
    if (meet<1) {
      const edge = 1.1-1.25*ramp(t,.04,.35);
      for (let x=0; x<width; x++) edgeAlpha[x] = inkWeight[x]*ramp(x/width,edge,edge+.15);
      for (let i=0; i<hueRoot.length; i++) rgb[4*i+3] = edgeAlpha[i%width]*hueRoot[i];
      ink(gold,.75*(1-meet));
      if (t>.25) {
        const edge = 1.2*ramp(t,.25,.56);
        for (let x=0; x<width; x++) edgeAlpha[x] = inkWeight[x]*(1-ramp(x/width,edge-.16,edge));
        for (let i=0; i<hueRoot.length; i++) rgb[4*i+3] = edgeAlpha[i%width]*tones[lightness[i]];
        ink(cyan,.62*(1-meet));
      }
    }
    if (meet>0) {
      for (let i=0; i<hueRoot.length; i++) rgb[4*i+3] = 255*hueRoot[i]*toneRoot[lightness[i]];
      ink("#ffe093",.79*meet*(1-ramp(t,.75,.94)));
    }
    out.globalAlpha = 1;
  };
}

export function RangeStudy({t}:{t:number}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const paint = useRef<Paint|null>(null);
  // Match the alpha field cadence to the two moving sheets. The physical
  // caliper still follows every camera tick.
  const step = Math.round(t*150)/150;
  const time = useRef(step);
  useEffect(()=>{
    const out = ref.current?.getContext("2d");
    const image = ref.current?.parentElement?.querySelector<HTMLImageElement>("[data-preview] img");
    if (!out || !image) return;
    const init = ()=>{
      if (!image.naturalWidth) return;
      paint.current = prepare(image,out) ?? null;
      paint.current?.(time.current);
    };
    if (image.complete) init();
    else image.addEventListener("load",init);
    return ()=>{
      image.removeEventListener("load",init);
      paint.current = null;
    };
  },[]);
  useEffect(()=>{
    time.current = step;
    paint.current?.(step);
  },[step]);
  return <canvas ref={ref} width={width*scale} height={height*scale} aria-hidden
    style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none"}}/>;
}
