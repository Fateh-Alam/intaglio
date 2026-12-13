"use client";

import { useEffect, useRef } from "react";

type Shot = "object" | "depth";
type Painter = (g: CanvasRenderingContext2D, t: number) => void;
type Preparation = Generator<void, Painter>;
const width = 800, height = 1000;

function smooth(low: number, high: number, x: number) {
  const u = Math.max(0, Math.min(1, (x - low) / (high - low)));
  return u * u * (3 - 2 * u);
}

function surface(w = width, h = height) {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  return el.getContext("2d", { willReadFrequently: true })!;
}

// Soften the mask alone so all of the original plaster detail survives.
// Two short box passes per axis give a tent kernel, including at the edges.
function* feather(field:Uint8Array) {
  const a = new Float32Array(field), b = new Float32Array(field.length);
  function* blur(source:Float32Array, dest:Float32Array, size:number, step:number) {
    const radius=3;
    const count=source.length/size;
    for (let line=0; line<count; line++) {
      if ((line & 15) === 0) yield;
      const start=line*(step===1?width:1);
      let sum=source[start]*radius;
      for (let k=0;k<=radius;k++) sum+=source[start+k*step];
      for (let k=0;k<size;k++) {
        dest[start+k*step]=sum/(2*radius+1);
        sum+=source[start+Math.min(size-1,k+radius+1)*step]-source[start+Math.max(0,k-radius)*step];
      }
    }
  }
  yield* blur(a,b,width,1); yield* blur(b,a,width,1);
  yield* blur(a,b,height,width); yield* blur(b,a,height,width);
  return a;
}

// Single positive seed on the plaster. Reject both a sharp edge and a slow
// drift too far from the original colour. Only then let the wash spread.
function* objectFilm(source: HTMLCanvasElement): Preparation {
  const plate = surface();
  plate.drawImage(source, 0, 0);
  const image = plate.getImageData(0, 0, width, height);
  const rgb = image.data;
  const x = 490, y = 198, start = x + y * width;
  const distance = (i: number, j: number) =>
    .27 * (rgb[i * 4] - rgb[j * 4]) ** 2 +
    .55 * (rgb[i * 4 + 1] - rgb[j * 4 + 1]) ** 2 +
    .18 * (rgb[i * 4 + 2] - rgb[j * 4 + 2]) ** 2;
  const tolerance = (15 * 2.55) ** 2;
  const queue = new Uint32Array(width * height), seen = new Uint8Array(width * height);
  queue[0] = start;
  seen[start] = 1;
  let tail = 1;
  function visit(i: number, j: number) {
    if (seen[j] || distance(i, j) > tolerance * .23 || distance(start, j) > tolerance) return;
    seen[j] = 1;
    queue[tail++] = j;
  }
  for (let head = 0; head < tail; head++) {
    if (!(head & 4095)) yield;
    const i = queue[head];
    if (i % width) visit(i, i - 1);
    if (i % width < width - 1) visit(i, i + 1);
    if (i >= width) visit(i, i - width);
    if (i < queue.length - width) visit(i, i + width);
  }
  // Break tiny bridges into window trim, then flood again from the same
  // seed. Reclaim the lost rim with a feathered coverage threshold.
  const support=yield* feather(seen);
  seen.fill(0);
  seen[start]=1;
  tail=1;
  function link(j:number) {
    if (seen[j] || support[j]<.77) return;
    seen[j]=1;
    queue[tail++]=j;
  }
  for (let head=0;head<tail;head++) {
    if (!(head & 4095)) yield;
    const i=queue[head];
    if (i%width) link(i-1);
    if (i%width<width-1) link(i+1);
    if (i>=width) link(i-width);
    if (i<seen.length-width) link(i+width);
  }
  const coverage=yield* feather(seen);
  for (let i=0;i<seen.length;i++) {
    if (!(i & 8191)) yield;
    const a=smooth(.04,.62,coverage[i])*.69;
    const p=i*4;
    rgb[p]+=a*(255-rgb[p]);
    rgb[p+1]+=a*(43-rgb[p+1]);
    rgb[p+2]+=a*(12-rgb[p+2]);
  }
  plate.putImageData(image, 0, 0);
  return (g, t) => {
    g.drawImage(source, 0, 0);
    g.save();
    g.beginPath();
    g.arc(x, y, 740 * smooth(.11, .84, t), 0, Math.PI * 2);
    g.clip();
    g.globalAlpha=1-smooth(.81,1,t);
    g.drawImage(plate.canvas, 0, 0);
    g.restore();
    g.save();
    g.globalAlpha=smooth(0,.07,t)*(1-smooth(.81,1,t));
    g.beginPath();
    g.arc(x, y, 22 + 10 * Math.sin(Math.PI * smooth(.03, .26, t)), 0, 2 * Math.PI);
    g.fillStyle = "#181719";
    g.fill();
    g.strokeStyle = "#fff6e7";
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.moveTo(x - 10, y); g.lineTo(x + 10, y);
    g.moveTo(x, y - 10); g.lineTo(x, y + 10);
    g.stroke();
    g.restore();
  };
}

// Hand-traced map for the 4:5 Firebird negative. The wall is far away,
// the street slopes up to the viewer and the wheel is the nearest plane.
function* depthFilm(source: HTMLCanvasElement): Preparation {
  const map = surface();
  map.save();
  map.scale(width / 460, height / 575);
  const street = map.createLinearGradient(0, 0, 0, 575);
  street.addColorStop(0, "#181818");
  street.addColorStop(.615, "#343434");
  street.addColorStop(.81, "#adadad");
  street.addColorStop(1, "#fefefe");
  map.fillStyle = street;
  map.fillRect(0, 0, 460, 575);
  // Register the bumper, tyre contact patch and sill to the source negative.
  const body = new Path2D();
  body.addPath(new Path2D(`M2002 793 L1825 947 H1660 Q1656 932 1638 936 L1559 949
    C1160 960 446 1015 230 1177 Q210 1169 181 1194 L181 1231 Q151 1238 148 1257
    L137 1265 L139 1344 Q140 1354 157 1354 L171 1450 Q177 1479 269 1515 L307 1526
    L335 1611 L319 1628 L331 1641 L349 1626 Q389 1675 439 1694 L372 1759 L351 1809
    L410 1792 Q428 1830 444 1814 L601 1716 L690 1721 Q710 1705 724 1666 L796 1663
    L766 1687 L764 1718 L721 1723 Q754 1759 823 1768
    C865 1930 1007 2055 1173 2055 L1322 2054 C1490 2049 1619 1892 1643 1756
    L1802 1765 L1907 1750 L2002 1755 Z`), new DOMMatrix().scale(460 / 2000));
  const steel = map.createRadialGradient(285, 380, 50, 285, 380, 267);
  steel.addColorStop(0, "#f6f6f6");
  steel.addColorStop(1, "#b3b3b3");
  map.fillStyle = steel;
  map.fill(body);
  map.restore();

  // Each blur runs on a small image pyramid. The soft wall and feathered
  // contour need different radii, while the foreground keeps source detail.
  // This replaces 48 full-size blends at the start of the depth shot.
  const pyramid = (input: HTMLCanvasElement, steps: number[]) => {
    let current = input;
    for (const w of steps) {
      const h = w * 1.25;
      const level = surface(w, h);
      level.imageSmoothingEnabled = true;
      level.drawImage(current, 0, 0, w, h);
      current = level.canvas;
    }
    return current;
  };
  // Treat the car like a die-cut print. The same boundary defines both
  // the focus mask and the lifted foreground of the depth demonstration.
  const cut = new Path2D();
  cut.addPath(body, new DOMMatrix().scale(width / 460, height / 575));
  const foreground = surface();
  foreground.save();
  foreground.clip(cut);
  foreground.drawImage(source,0,0);
  foreground.restore();
  foreground.lineWidth=4;
  foreground.strokeStyle="#ffc486";
  foreground.stroke(cut);
  yield;
  // Make a clean rear plate once. Extend the empty plaster, kerb and
  // asphalt from the photograph instead of sliding a copy over the car.
  const rear = surface();
  rear.drawImage(source, 0, 0, 722, 363, 0, 0, 722, 363);
  rear.drawImage(source, 722, 0, 78, 310, 722, 0, 78, 363);
  rear.drawImage(source, 0, 363, 180, 66, 0, 363, 610, 170);
  rear.drawImage(source, 610, 363, 112, 11, 610, 363, 112, 170);
  rear.drawImage(source, 722, 245, 78, 65, 722, 363, 78, 170);
  rear.drawImage(source, 0, 533, 52, 87, 0, 533, width, 87);
  rear.drawImage(source, 0, 620, 118, 106, 0, 620, width, 106);
  rear.drawImage(source, 0, 827, width, 173, 0, 726, width, 274);
  rear.drawImage(pyramid(rear.canvas,[400,200,120,240]),0,0,width,height);
  const shade = rear.createLinearGradient(0,0,0,height);
  shade.addColorStop(0,"#23496877");
  shade.addColorStop(.48,"#203753aa");
  shade.addColorStop(.72,"#392f33ab");
  shade.addColorStop(1,"#ffaf5d57");
  rear.fillStyle=shade;
  rear.fillRect(0,0,width,height);
  // The contact shadow stays on the road when the die lifts.
  rear.save();
  rear.translate(514,790);
  rear.scale(1,.16);
  const shadow=rear.createRadialGradient(0,0,30,0,0,470);
  shadow.addColorStop(0,"#100f18ef");
  shadow.addColorStop(1,"#100f1800");
  rear.fillStyle=shadow;
  rear.fillRect(-470,-470,940,940);
  rear.restore();
  yield;
  const finish = surface();
  finish.drawImage(pyramid(source, [400, 200, 100, 80, 160]), 0, 0, width, height);
  map.drawImage(pyramid(map.canvas, [400, 200, 160, 320]), 0, 0, width, height);
  const light = Float32Array.from({length:256}, (_, i) => 255 * Math.pow(i / 255, .8));
  yield;
  const composite = finish.getImageData(0, 0, width, height);
  const out = composite.data;
  const tinted = map.getImageData(0, 0, width, height);
  const field = tinted.data;
  const far=[35,73,104], near=[255,175,93];
  yield;
  const original = source.getContext("2d")!.getImageData(0, 0, width, height).data;
  for (let i = 0; i < out.length; i += 4) {
    if (!(i & 16383)) yield;
    const coverage = smooth(.54, .73, field[i] / 255);
    // Colour the distance map over the actual image. A warm contour
    // identifies the feather without flattening the car into a white shape.
    const distance=field[i]/255;
    const band=4*coverage*(1-coverage);
    const weight=.44-.31*coverage+.43*band;
    const grey = .24 * out[i] + .67 * out[i + 1] + .09 * out[i + 2];
    for (let c = 0; c < 3; c++) {
      const ink=far[c]+(near[c]-far[c])*distance;
      field[i+c]=original[i+c]*(1-weight)+ink*weight;
      const local = light[original[i + c]];
      out[i + c] = grey + (local - grey) * coverage;
    }
  }
  map.putImageData(tinted,0,0);
  finish.putImageData(composite, 0, 0);
  return (g, t) => {
    g.drawImage(source,0,0);
    g.save();
    g.globalAlpha=smooth(0,.18,t);
    g.drawImage(map.canvas,0,0);
    g.restore();
    // Keep both planes opaque throughout the move. Dissolve only
    // while the foreground is registered to the original photograph.
    const split=smooth(.08,.17,t)*(1-smooth(.73,.81,t));
    const lift=smooth(.17,.39,t)*(1-smooth(.53,.73,t));
    if (split>0) {
      g.save();
      g.globalAlpha=split;
      g.drawImage(rear.canvas,0,0);
      g.drawImage(foreground.canvas,-27*lift,-122*lift);
      g.restore();
    }
    // The focus edge tracks the wall until the car touches down.
    const edge = height*(.153*smooth(.06,.35,t)+.16*smooth(.53,.78,t)+.687*smooth(.78,.98,t));
    if (edge<=0) return;
    g.drawImage(finish.canvas,0,0,width,edge,0,0,width,edge);
    g.save();
    g.globalAlpha=smooth(0,40,edge)*(1-smooth(height-40,height,edge));
    g.fillStyle="#fff0d9a8";
    g.fillRect(0,edge-1,width,2);
    g.fillStyle="#fe5825";
    g.fillRect(0,edge-3,42,6);
    g.fillRect(width-42,edge-3,42,6);
    g.beginPath();
    g.arc(width-25,edge,15,0,Math.PI*2);
    g.fillStyle="#201a16";
    g.fill();
    g.strokeStyle="#fff4da";
    g.lineWidth=2;
    g.stroke();
    g.beginPath();
    g.arc(width-25,edge,8,0,Math.PI*2);
    g.fillStyle="#ff602c";
    g.fill();
    g.restore();
  };
}

// Prepare only the bundled photograph. Work in short turns between frames so
// even a software canvas gets to the next paint while the mask is building.
// A chapter jump shares the running job and prioritises the requested plate.
interface Plate {
  paint?: Painter;
  job?: Preparation;
  listeners: Set<() => void>;
}
function preparations() {
  const plates: Record<Shot, Plate> = {
    object: { listeners: new Set() }, depth: { listeners: new Set() },
  };
  const image = new Image();
  let pending = 0, closed = false;
  function advance() {
    if (closed) return;
    const {object, depth} = plates;
    const plate = depth.listeners.size && !depth.paint ? depth : !object.paint ? object : depth;
    if (plate.paint || !plate.job) return;
    const until = performance.now() + 1.8;
    do {
      const result = plate.job.next();
      if (result.done) {
        plate.paint = result.value;
        plate.job = undefined;
        plate.listeners.forEach(update => update());
        break;
      }
    } while (performance.now() < until);
    if (!object.paint || !depth.paint) pending = window.setTimeout(advance, 12);
  }
  image.onload = () => {
    if (closed) return;
    const source = surface();
    source.drawImage(image, 0, 0, width, height);
    plates.object.job = objectFilm(source.canvas);
    plates.depth.job = depthFilm(source.canvas);
    pending = window.setTimeout(advance, 0);
  };
  image.src = "/demo.jpg";
  return {
    plates,
    close() {
      closed = true;
      image.onload = null;
      clearTimeout(pending);
    },
  };
}
let session: ReturnType<typeof preparations> | undefined;
let users = 0;
export function prepareSelections() {
  session ??= preparations();
  users++;
  return () => {
    if (--users === 0) {
      session?.close();
      session = undefined;
    }
  };
}

export function SelectionFilm({ id, t }: { id: Shot; t: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(t);
  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    const release = prepareSelections();
    const plate = session!.plates[id];
    const paint = () => plate.paint?.(g, time.current);
    plate.listeners.add(paint);
    return () => {
      plate.listeners.delete(paint);
      release();
    };
  }, [id]);
  useEffect(() => {
    time.current = t;
    const g = canvas.current?.getContext("2d");
    if (g) session?.plates[id].paint?.(g, t);
  }, [t, id]);
  return <canvas ref={canvas} width={width} height={height} aria-hidden
    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
}
