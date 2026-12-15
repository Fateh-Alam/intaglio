import { DITHER_PALETTES, hexRgb, isDiffusionMethod, type CreativeEffect, type DiffusionMethod, type DitherMethod } from "../../effects/settings";

type Tap = readonly [dx: number, dy: number, weight: number];

// Each matrix lists the neighbors that receive the current pixel's quantization
// error, in left-to-right scan order. Atkinson deliberately propagates 6/8.
const diffusion: Record<DiffusionMethod, { divisor: number; taps: readonly Tap[] }> = {
  floyd: { divisor: 16, taps: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] },
  atkinson: { divisor: 8, taps: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] },
  burkes: { divisor: 32, taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2]] },
  stucki: { divisor: 42, taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2],
    [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]] },
  jarvis: { divisor: 48, taps: [[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3],
    [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]] },
  sierra: { divisor: 32, taps: [[1, 0, 5], [2, 0, 3], [-2, 1, 2], [-1, 1, 4], [0, 1, 5], [1, 1, 4], [2, 1, 2],
    [-1, 2, 2], [0, 2, 3], [1, 2, 2]] },
  sierra2: { divisor: 16, taps: [[1, 0, 4], [2, 0, 3], [-2, 1, 1], [-1, 1, 2], [0, 1, 3], [1, 1, 2], [2, 1, 1]] },
  sierraLite: { divisor: 4, taps: [[1, 0, 2], [-1, 1, 1], [0, 1, 1]] },
};

const bayerSizes: Partial<Record<DitherMethod, number>> = { bayer2: 2, bayer4: 4, bayer8: 8, bayer16: 16 };
const bayerQuad = [0, 2, 3, 1];
const fract = (x: number) => x - Math.floor(x);
const posterize = (channel: number) => Math.round(Math.min(255, Math.max(0, channel)) / 51) * 51;
const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// Keep the WebGL fallback at the same precision as raster.wgsl. One
// differently rounded palette decision changes the diffusion errors carried
// into the rest of the row and, for a serpentine scan, all following rows.
const f32 = Math.fround;
const red = f32(0.2126), green = f32(0.7152), blue = f32(0.0722);
function shaderLuma(r: number, g: number, b: number): number {
  // Metal contracts the dot product into a multiply followed by two
  // multiply-adds. Round after each addition, not between its two terms.
  const rg = f32(f32(r * red) + g * green);
  return f32(rg + b * blue);
}

function whiteNoise(x: number, y: number): number {
  const hash = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0;
  return (Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0) / 4294967296;
}

// Rank high-pass noise on a torus so the tiled threshold has a uniform density
// and its low-frequency energy is reduced.
const blueNoise = (() => {
  const width = 16;
  const ranks = Array.from({ length: width * width }, (_, index) => {
    const x = index % width, y = Math.floor(index / width);
    const neighborhood = whiteNoise((x - 1) & 15, y) + whiteNoise((x + 1) & 15, y)
      + whiteNoise(x, (y - 1) & 15) + whiteNoise(x, (y + 1) & 15);
    return { index, score: whiteNoise(x, y) - neighborhood * 0.25 };
  }).sort((a, b) => a.score - b.score);
  const matrix = new Float32Array(width * width);
  ranks.forEach(({ index }, rank) => { matrix[index] = (rank + 0.5) / ranks.length; });
  return matrix;
})();

function threshold(method: DitherMethod, x: number, y: number): number {
  const bayerSize = bayerSizes[method];
  if (bayerSize) {
    let rank = 0;
    for (let n = 1; n < bayerSize; n *= 2) rank = rank * 4 + bayerQuad[((x & n) ? 1 : 0) + ((y & n) ? 2 : 0)];
    return (rank + 0.5) / (bayerSize * bayerSize);
  }
  switch (method) {
    case "dots": {
      const a = fract(x / 7) - 0.5;
      const b = fract(y / 7) - 0.5;
      return Math.min(1, (a * a + b * b) * 3.3);
    }
    case "radial": {
      // Mirror the Apple GPU's fast length and reciprocal division. At a
      // ring boundary even a single ULP can reverse the black/white decision.
      const squared = f32(x * x + y * y);
      if (squared === 0) return 0;
      const radius = f32(squared * f32(1 / Math.sqrt(squared)));
      return fract(f32(radius * f32(1 / 6)));
    }
    case "horizontal": return fract(y / 4);
    case "vertical": return fract(x / 4);
    case "diagonal": return fract((x + y) / 6);
    case "noise": return whiteNoise(x, y);
    case "blueNoise": return blueNoise[(x & 15) + (y & 15) * 16];
    default: return 0.5;
  }
}

function diffusionTaps(layer: CreativeEffect): Tap[] | undefined {
  if (!isDiffusionMethod(layer.dither)) return;
  const { divisor, taps } = diffusion[layer.dither];
  return taps.map(([dx, dy, weight]) => [dx, dy, f32(weight * layer.detail / divisor)]);
}

export function ditherRgba(pixels: Uint8Array, width: number, height: number, layer: CreativeEffect): void {
  const palette = (layer.palette === "custom" ? layer.customPalette : DITHER_PALETTES[layer.palette].colors)
    .map((color) => {
      const [r, g, b] = hexRgb(color).map((channel) => Math.round(channel * 255));
      // Palette luminance is a packed constant, computed in double precision.
      return { r, g, b, luma: f32(luma(r, g, b)) };
    });
  const luminanceOnly = ["mono", "gray4", "gray8", "gameboy", "amber", "sepia", "blueprint"].includes(layer.palette);
  const taps = diffusionTaps(layer);
  const working = taps ? new Float32Array(width * height * 3) : null;
  const theta = layer.angle * Math.PI / 180;
  const c = f32(Math.cos(theta)), s = f32(Math.sin(theta));
  const amplitude = f32((layer.palette === "original" ? 51 : 255) * layer.detail);
  const phase = f32(layer.phase * (bayerSizes[layer.dither] ?? 16));
  for (let y = height - 1; y >= 0; y--) {
    const direction = (height - 1 - y) % 2 === 0 ? 1 : -1;
    for (let column = 0; column < width; column++) {
      const x = direction === 1 ? column : width - 1 - column;
      const index = y * width + x;
      const i = index * 4;
      if (pixels[i + 3] === 0) continue;
      const gray = luminanceOnly ? shaderLuma(pixels[i], pixels[i + 1], pixels[i + 2]) : 0;
      const workingIndex = index * 3;
      let bias = 0;
      if (!working) {
        const rx = f32(f32(x * c) - y * s);
        const ry = f32(f32(x * s) + y * c);
        const u = Math.floor(f32(f32(rx + phase) + 0.5));
        const v = Math.floor(f32(ry + 0.5));
        const level = f32(threshold(layer.dither, u, v));
        bias = f32(f32(0.5 - level) * amplitude);
      }
      let r = f32((luminanceOnly ? gray : pixels[i]) + bias);
      let g = f32((luminanceOnly ? gray : pixels[i + 1]) + bias);
      let b = f32((luminanceOnly ? gray : pixels[i + 2]) + bias);
      if (layer.invert) { r = f32(255 - r); g = f32(255 - g); b = f32(255 - b); }
      if (working) {
        r = f32(r + working[workingIndex]);
        g = f32(g + working[workingIndex + 1]);
        b = f32(b + working[workingIndex + 2]);
      }
      const lightness = luminanceOnly ? shaderLuma(r, g, b) : 0;
      let closest = palette[0];
      let distance = Number.POSITIVE_INFINITY;
      for (const color of palette) {
        const d = luminanceOnly
          ? (lightness - color.luma) ** 2
          : (r - color.r) ** 2 * 0.24 + (g - color.g) ** 2 * 0.62 + (b - color.b) ** 2 * 0.14;
        if (d < distance) { closest = color; distance = d; }
      }
      const qr = closest?.r ?? posterize(r), qg = closest?.g ?? posterize(g), qb = closest?.b ?? posterize(b);
      pixels[i] = Math.round(qr);
      pixels[i + 1] = Math.round(qg);
      pixels[i + 2] = Math.round(qb);
      if (!working || !taps) continue;
      const dr = f32(r - qr), dg = f32(g - qg), db = f32(b - qb);
      for (const [dx, dy, w] of taps) {
        const destX = x + dx * direction, destY = y - dy;
        if (destX < 0 || destX >= width || destY < 0) continue;
        const dest = (destY * width + destX) * 3;
        // Float32Array rounds once after the multiply-add, like errors[] on Metal.
        working[dest] += dr * w;
        working[dest + 1] += dg * w;
        working[dest + 2] += db * w;
      }
    }
  }
}

export function sortRgba(pixels: Uint8Array, width: number, height: number, layer: CreativeEffect): void {
  const vertical = Math.abs(layer.angle) > 45 && Math.abs(layer.angle) < 135;
  const descending = layer.angle < -45 || layer.angle >= 135;
  const lines = vertical ? width : height;
  const length = vertical ? height : width;
  const runLimit = Math.max(2, Math.round(layer.size * Math.min(width, height) / 190));
  const threshold = layer.detail * 255;
  for (let line = 0; line < lines; line++) {
    const at = (offset: number) => (vertical ? (height - 1 - offset) * width + line : line * width + offset) * 4;
    let start = 0;
    let run: Array<{ value: number; rgb: [number, number, number] }> = [];
    const flush = () => {
      run.sort((a, b) => descending ? b.value - a.value : a.value - b.value);
      run.forEach(({ rgb }, index) => pixels.set(rgb, at(start + index)));
      run = [];
    };
    for (let x = 0; x < length; x++) {
      const i = at(x);
      const value = luma(pixels[i], pixels[i + 1], pixels[i + 2]);
      if (value < threshold || pixels[i + 3] === 0) { if (run.length) flush(); continue; }
      if (!run.length) start = x;
      run.push({ value, rgb: [pixels[i], pixels[i + 1], pixels[i + 2]] });
      if (run.length === runLimit) flush();
    }
    if (run.length) flush();
  }
}

// Matches the packed grid constants in etch-core/creative_raster.rs.
export function rasterPlan(layer:CreativeEffect,w:number,h:number){
 const sort=layer.effect==="pixel-sort",small=Math.min(w,h);
 const cell=Math.max(1,sort?Math.max(w,h)/1024:layer.size*small/720,Math.sqrt(w*h)/1024);
 const width=Math.max(1,Math.round(w/cell)),height=Math.max(1,Math.round(h/cell));
 const params=new Array<number>(16).fill(0);
 if(sort){
  const vertical=Math.abs(layer.angle)>45&&Math.abs(layer.angle)<135;
  params[0]=1;
  params.splice(12,4,+vertical,+(layer.angle< -45||layer.angle>=135),Math.max(2,Math.round(layer.size*Math.min(width,height)/190)),layer.detail*255);
  return {width,height,constants:new Float32Array(params),nx:vertical?width:height,ny:1,dispatches:1,bytes:16};
 }
 const colors=layer.palette==="custom"?layer.customPalette:DITHER_PALETTES[layer.palette].colors;
 params[1]=colors.length;
 params[2]=+["mono","gray4","gray8","gameboy","amber","sepia","blueprint"].includes(layer.palette);
 params[3]=+layer.invert;
 for(const color of colors){
  const [r,g,b]=hexRgb(color).map(v=>Math.round(v*255));
  params.push(r,g,b,luma(r,g,b));
 }
 const taps=diffusionTaps(layer);
 if(taps){
  params[4]=taps.length;
  for(const [dx,dy,tap] of taps)params.push(dx,dy,tap,0);
  return {width,height,constants:new Float32Array(params),nx:1,ny:1,dispatches:Math.ceil(width*height/4096),bytes:16*(1+width*height)};
 }
 const n=layer.dither==="dots"?7:layer.dither==="diagonal"?6:layer.dither==="radial"?-1:layer.dither==="noise"?0:16;
 params[5]=(layer.palette==="original"?51:255)*layer.detail;
 const t=layer.angle*Math.PI/180;
 params.splice(8,4,Math.cos(t),Math.sin(t),layer.phase*(bayerSizes[layer.dither]??16),n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)params.push(threshold(layer.dither,x,y),0,0,0);
 return {width,height,constants:new Float32Array(params),nx:Math.ceil(width/64),ny:height,dispatches:1,bytes:16};
}
