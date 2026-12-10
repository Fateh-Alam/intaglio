import * as THREE from "three";
import edgeprint from "../../components/brand/edgeprint.json";

/**
 * Silver grains on a GPU. Each grain has three homes: drifting dust, a place
 * in a line of type, and a pixel of a photograph. Two uniforms move every
 * grain between them; development reaches dark tones first, as a print does
 * in the tray.
 */

export interface Rect { x: number; y: number; width: number; height: number }

const vertexShader = /* glsl */ `
attribute vec2 aDust;
attribute vec2 aWord;
attribute vec2 aPhoto;
attribute vec3 aColor;
attribute float aSeed;
attribute float aTone;
uniform float uTime;
uniform float uWord;
uniform float uDevelop;
uniform vec2 uPointer;
uniform float uPush;
uniform float uCell;
uniform float uRatio;
uniform vec2 uViewport;
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;

float window01(float value, float start, float width) { return smoothstep(start, start + width, value); }

void main() {
  float s = aSeed;
  vec2 drift = vec2(sin(uTime * (0.21 + s * 0.27) + s * 41.0), cos(uTime * (0.17 + s * 0.31) + s * 23.0)) * (14.0 + s * 22.0);
  vec2 dust = aDust + drift;
  float hasWord = step(-9000.0, aWord.x);
  float wordK = window01(uWord, s * 0.45, 0.55) * hasWord;
  vec2 word = aWord + vec2(sin(uTime * 1.3 + s * 90.0), cos(uTime * 1.1 + s * 70.0)) * 0.6;
  vec2 p = mix(dust, word, wordK);
  float developK = window01(uDevelop, aTone * 0.55 + s * 0.12, 0.33);
  float eased = developK * developK * (3.0 - 2.0 * developK);
  p = mix(p, aPhoto, eased);
  vec2 away = p - uPointer;
  float d = length(away);
  p += normalize(away + 1e-4) * uPush * 70.0 * exp(-d * d / 9000.0) * (1.0 - eased * 0.85);
  vec2 clip = (p / uViewport) * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  float dustSize = 1.1 + s * 2.1;
  float wordSize = 2.1 + s * 0.9;
  gl_PointSize = mix(mix(dustSize, wordSize, wordK), uCell * 1.18, eased) * uRatio;
  vec3 silver = vec3(0.83, 0.845, 0.86) * (0.55 + 0.45 * sin(uTime * (0.8 + s) + s * 30.0) * 0.5 + 0.25);
  float luma = dot(aColor, vec3(0.2126, 0.7152, 0.0722));
  vec3 developed = mix(vec3(luma), aColor, window01(uDevelop, 0.55, 0.45));
  vColor = mix(mix(silver, vec3(0.93, 0.92, 0.9), wordK), developed, eased);
  vAlpha = mix(mix(0.32 + s * 0.4, 0.95, wordK), 1.0, eased);
  vSeed = s;
}
`;

const fragmentShader = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vSeed;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  // Slightly faceted crystals rather than perfect discs.
  float a = atan(q.y, q.x);
  float r = length(q) * (1.0 + 0.12 * sin(a * 5.0 + vSeed * 40.0));
  float edge = 1.0 - smoothstep(0.38, 0.5, r);
  if (edge <= 0.0) discard;
  gl_FragColor = vec4(vColor, vAlpha * edge);
}
`;

const NO_WORD = -10000;

export class GrainField {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new THREE.BufferGeometry();
  private readonly material: THREE.ShaderMaterial;
  private readonly count: number;
  private viewport = { width: 1, height: 1 };

  constructor(private readonly canvas: HTMLCanvasElement, count: number) {
    this.count = count;
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: false });
    this.renderer.setClearColor(0x000000, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        uTime: { value: 0 }, uWord: { value: 0 }, uDevelop: { value: 0 },
        uPointer: { value: new THREE.Vector2(-9999, -9999) }, uPush: { value: 0 },
        uCell: { value: 3 }, uRatio: { value: 1 }, uViewport: { value: new THREE.Vector2(1, 1) },
      },
    });
    const seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) seeds[i] = Math.random();
    this.geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
    for (const [name, size] of [["aDust", 2], ["aWord", 2], ["aPhoto", 2], ["aColor", 3], ["aTone", 1]] as const) {
      this.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(count * size), size));
    }
    this.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.geometry.setDrawRange(0, count);
    const points = new THREE.Points(this.geometry, this.material);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  get uniforms() { return this.material.uniforms as Record<"uTime" | "uWord" | "uDevelop" | "uPush" | "uCell" | "uRatio", { value: number }> & { uPointer: { value: THREE.Vector2 } }; }

  resize(width: number, height: number, ratio: number): void {
    this.viewport = { width, height };
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.material.uniforms.uViewport.value.set(width, height);
    this.material.uniforms.uRatio.value = ratio;
  }

  /** Scatter grains across the viewport, denser toward the middle. */
  scatter(): void {
    const dust = this.geometry.getAttribute("aDust") as THREE.BufferAttribute;
    const { width, height } = this.viewport;
    for (let i = 0; i < this.count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.pow(Math.random(), 0.7) * 0.75;
      dust.setXY(i, width * (0.5 + Math.cos(angle) * radius * 0.85), height * (0.5 + Math.sin(angle) * radius));
    }
    dust.needsUpdate = true;
  }

  /** Sample the same vector outline used by the navigation and printed assets. */
  setWordmark(rect: Rect): void {
    const sample = document.createElement("canvas");
    const scale = 0.75;
    sample.width = Math.max(1, Math.round(rect.width * scale));
    sample.height = Math.max(1, Math.round(rect.height * scale));
    const context = sample.getContext("2d", { willReadFrequently: true })!;
    const fit = Math.min(sample.width / edgeprint.width, sample.height / edgeprint.height);
    context.translate((sample.width - edgeprint.width * fit) / 2, (sample.height - edgeprint.height * fit) / 2);
    context.scale(fit, fit);
    context.fill(new Path2D(edgeprint.letters.map(letter => letter.path).join("")), "evenodd");
    this.sampleWord(context, rect, scale);
  }

  /** Give grains a place in a line (or lines) of type, centred in `rect`. */
  setWords(lines: string[], fontFamily: string, rect: Rect, weight = 300): void {
    const sample = document.createElement("canvas");
    const scale = 0.5;
    sample.width = Math.max(1, Math.round(rect.width * scale));
    sample.height = Math.max(1, Math.round(rect.height * scale));
    const context = sample.getContext("2d", { willReadFrequently: true })!;
    let size = sample.height / (lines.length * 1.25);
    context.font = `${weight} ${size}px ${fontFamily}`;
    const widest = Math.max(...lines.map((line) => context.measureText(line).width));
    size = Math.min(size, size * (sample.width * 0.94) / Math.max(widest, 1));
    context.font = `${weight} ${size}px ${fontFamily}`;
    context.fillStyle = "#fff";
    context.textAlign = "center";
    context.textBaseline = "middle";
    lines.forEach((line, index) => context.fillText(line, sample.width / 2, sample.height / 2 + (index - (lines.length - 1) / 2) * size * 1.2));
    this.sampleWord(context, rect, scale);
  }

  private sampleWord(context: CanvasRenderingContext2D, rect: Rect, scale: number): void {
    const sample = context.canvas;
    const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
    const spots: number[] = [];
    for (let y = 0; y < sample.height; y++) for (let x = 0; x < sample.width; x++) {
      if (pixels[(y * sample.width + x) * 4 + 3] > 140) spots.push(x, y);
    }
    const word = this.geometry.getAttribute("aWord") as THREE.BufferAttribute;
    const available = spots.length / 2;
    const used = Math.min(this.count, Math.round(available * 0.9));
    for (let i = 0; i < this.count; i++) {
      if (i >= used || available === 0) { word.setXY(i, NO_WORD, NO_WORD); continue; }
      const pick = Math.floor((i / used) * available + Math.random() * 0.999) % available;
      word.setXY(i, rect.x + (spots[pick * 2] + Math.random()) / scale, rect.y + (spots[pick * 2 + 1] + Math.random()) / scale);
    }
    word.needsUpdate = true;
  }

  /** Give every grain a pixel of `image`, laid out in `rect`. */
  setPhoto(image: CanvasImageSource & { width: number; height: number }, rect: Rect): void {
    const aspect = image.width / image.height;
    const columns = Math.max(1, Math.round(Math.sqrt(this.count * aspect)));
    const rows = Math.max(1, Math.floor(this.count / columns));
    const sample = document.createElement("canvas");
    sample.width = columns;
    sample.height = rows;
    const context = sample.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, columns, rows);
    const pixels = context.getImageData(0, 0, columns, rows).data;
    const photo = this.geometry.getAttribute("aPhoto") as THREE.BufferAttribute;
    const color = this.geometry.getAttribute("aColor") as THREE.BufferAttribute;
    const tone = this.geometry.getAttribute("aTone") as THREE.BufferAttribute;
    const cellX = rect.width / columns;
    const cellY = rect.height / rows;
    for (let i = 0; i < this.count; i++) {
      const cell = i % (columns * rows);
      const cx = cell % columns;
      const cy = Math.floor(cell / columns);
      const o = cell * 4;
      const r = pixels[o] / 255, g = pixels[o + 1] / 255, b = pixels[o + 2] / 255;
      photo.setXY(i, rect.x + (cx + 0.5) * cellX, rect.y + (cy + 0.5) * cellY);
      color.setXYZ(i, r, g, b);
      tone.setX(i, 0.2126 * r + 0.7152 * g + 0.0722 * b);
    }
    photo.needsUpdate = color.needsUpdate = tone.needsUpdate = true;
    this.material.uniforms.uCell.value = Math.max(cellX, cellY);
  }

  render(): void { this.renderer.render(this.scene, this.camera); }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.renderer.dispose();
  }
}
