"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import type { SpectralMode } from "./onboarding";

const MODES: readonly SpectralMode[] = ["library", "edit", "masks", "grade", "motion", "exposure", "stock", "deliver", "arrival"];

const vertex = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }
`;

const fragment = `
precision highp float;
uniform vec2 resolution, pointer;
uniform float adjustment, pulse, time;
uniform float chapters[9];
uniform vec3 inputDrops[5];

float heightAt(vec2 q) {
  float fold = sin(3.25*q.x + 1.2*sin(q.y*2.75)) * cos(q.y*3.6 + q.x*.65);
  return .46 + .24*fold + .15*sin(4.3*length(q + vec2(.16,-.18)) + .35*sin(q.x*5.));
}

vec3 spectrumAt(float h, float path) {
  vec3 phase = 6.283185 * path / vec3(656., 546., 456.);
  vec3 band = pow(clamp(.5 - .5 * cos(phase), 0., 1.), vec3(1.4));
  float silver = dot(band, vec3(.23,.59,.18));
  vec3 color = mix(vec3(silver), band, .77) * vec3(.91,.97,1.);
  float ridge = pow(clamp(1. - abs(sin(9.2*h)), 0., 1.), 12.);
  return color * (.72 + .23 * smoothstep(.04,.82,h)) + ridge * vec3(.10,.12,.17);
}

float ripple(vec2 q) {
  float result = 0.;
  for (int i=0; i<5; i++) {
    vec3 drop = inputDrops[i];
    if (drop.z < 0.) continue;
    float d = length(q - drop.xy);
    float front = min(.18, drop.z * .16);
    float boundary = 1. - smoothstep(.12,.29,d);
    result += .18 * sin(50. * (d-front)) * exp(-13. * abs(d-front) - .77*drop.z) * boundary;
  }
  return result;
}

float mirroredLight(vec2 p) {
  float waves = sin(20.*p.y + 2.5*sin(3.2*p.x) + .38*time);
  float small = sin(49.*p.y - 14.*p.x + .21*time) * .31;
  float sweep = exp(-1.6 * abs(p.x + .18)) * exp(-7.0 * abs(p.y - .07*sin(3.*p.x)));
  return .007 + sweep * (.018+.026*pow(max(0., (waves + small)*.64+.34), 7.0));
}

vec3 oilRim(vec2 q, vec2 center, float radius, float phase) {
  vec2 p = q - center;
  float theta = atan(p.y,p.x);
  float shape = radius * (1. + .075*sin(theta*3.+phase) + .035*cos(theta*5. + phase*.7));
  float d = length(p) - shape;
  vec2 N = p / max(.001,length(p));
  float band = exp(-101. * abs(d));
  float lip = exp(-205. * abs(d+.009));
  float specular = pow(max(0., .56+.44*cos(theta+1.2+phase*.48)), 7.);
  vec3 bent = vec3(
    mirroredLight(q + N*.033),
    mirroredLight(q + N*.043),
    mirroredLight(q + N*.058)
  );
  vec3 diffraction = (.54 + .17*cos((theta*2. + phase + d*52.) + vec3(.18,1.13,2.15))) * vec3(1.08,.86,.69);
  return bent * band * 2.1 + band * specular * diffraction * .31
    + lip * (.023 + .095*specular) * vec3(.91,.77,.63);
}

vec3 blackWater(vec2 q) {
  float wave = ripple(q);
  vec2 p = q + vec2(wave*.02, wave*.08);
  vec3 water = mirroredLight(p) * vec3(.77,.72,.65);
  water += .012 * exp(-6.4*abs(sin(13.*p.y+3.1*sin(p.x*1.7)-.31*time)))
    * exp(-1.8*length(p+vec2(.0,.22))) * vec3(.79,.73,.64);
  float drift = sin(time*.24)*.014;
  water += oilRim(p, vec2(-.25+drift,.12), .205 + adjustment*.06, .3);
  water += oilRim(p, vec2(.24-drift,.035), .126, 2.0);
  water += oilRim(p, vec2(.39,-.12+drift*.6), .056, 3.1);
  water += water * .4 * abs(wave);
  return water;
}

vec3 landscape(vec2 q) {
  float peak = .10 + .11*sin(q.x*5.8) + .046*sin(q.x*17.0+.4) + .022*sin(q.x*37.);
  float ridge = smoothstep(-.004,.004,q.y-peak);
  vec3 sky = mix(vec3(.28,.47,.57),vec3(.045,.095,.18),smoothstep(-.15,.72,q.y));
  sky += vec3(.55,.39,.24) * (1. - smoothstep(.143,.15,length(q-vec2(.27,.23))));
  vec3 land = mix(vec3(.051,.11,.17),vec3(.15,.26,.31),smoothstep(-.5,.29,q.y));
  float reflection = .018 * sin(q.y*112. + .38*sin(q.x*8.));
  return mix(land + reflection*(1.-smoothstep(-.38,-.1,q.y)), sky, ridge);
}

vec3 chapter(vec2 q, float h, float n, int index) {
  vec3 base = spectrumAt(h, 190. + h*990.);
  vec3 photo = landscape(q);
  if (index == 0) {
    vec2 cell = fract((q + .5) * vec2(3.3, 2.7)) - .5;
    vec2 card = floor((q + .5) * vec2(3.3, 2.7));
    float mat = 1. - smoothstep(.43,.45,max(abs(cell.x),abs(cell.y)));
    float frame = 1. - smoothstep(.41,.43,max(abs(cell.x),abs(cell.y+.045)));
    float scan = exp(-16. * abs(q.y - (adjustment-.5) - .12*pulse));
    vec3 thumbnail = landscape(cell*.96 + card*.13) * (1.12 + .10*card.x);
    return mix(vec3(.028,.032,.049), mix(vec3(.16,.19,.24), thumbnail * (.59 + scan*.63), frame), mat);
  }
  if (index == 1) {
    float split = (adjustment-.5)*1.55 + .12*pulse;
    float wipe = smoothstep(split-.007, split+.007, q.x);
    return mix(pow(photo,vec3(1.21)), photo * vec3(1.33,1.05,.91) + .038, wipe) + vec3(.24)*exp(-180. * abs(q.x-split));
  }
  if (index == 2) {
    float mask = 1. - smoothstep(.09,.1+adjustment*.34,length(q-pointer));
    vec3 lifted = photo * vec3(1.2,1.35,1.49) + .09;
    return mix(photo, lifted, mask) + vec3(.18,.27,.36) * 4.*mask*(1.-mask)*pulse;
  }
  if (index == 3) {
    float separation = adjustment * (1. + .28*pulse);
    float tone = dot(photo,vec3(.22,.71,.07));
    vec3 graded = photo * mix(vec3(.86,.99,1.24),vec3(1.6,1.12,.79),smoothstep(.04,.4,tone)*separation);
    float trace = exp(-145.*abs(q.y + .32 - .16*pow(clamp((q.x+.7)/1.4,0.,1.),1.+1.5*separation)));
    return mix(photo, graded, adjustment) + trace*vec3(.22,.7,.83);
  }
  if (index == 4) {
    float movingFilm = h + ripple(q);
    return spectrumAt(movingFilm, 170. + max(.015,movingFilm) * (840. + adjustment*1080.));
  }
  if (index == 5) {
    vec2 sheet = q - pointer * .52 - vec2(.12,.07);
    float layer = .43 + .32*sin(3.8*sheet.y+1.5*cos(4.2*sheet.x));
    vec3 extra = spectrumAt(layer, 182. + layer*1310.);
    float boundary = 1. - smoothstep(.48,.65,length(sheet*vec2(.81,1.)));
    return mix(base, 1.-(1.-base)*(1.-extra*.84), adjustment*boundary);
  }
  if (index == 6) {
    float sweep = exp(-7.*abs(q.x-pointer.x-.25*pulse));
    float exposure = dot(base,vec3(.21,.72,.07));
    vec3 shaped = base * mix(vec3(.72,.92,1.1),vec3(1.05,.84,.73), exposure*.8+.17);
    shaped += n * (.03+adjustment*.16) * (.22+.78*(1.-exposure));
    return mix(base, shaped, adjustment) + .045*sweep*adjustment;
  }
  if (index == 8) {
    float liquid = h + ripple(q);
    return spectrumAt(liquid, 125. + liquid*(1000.+950.*adjustment));
  }
  vec2 frame = abs(q - pointer*.075);
  float aperture = mix(.23,.49,adjustment);
  float edge = max(frame.x*.75 - aperture, frame.y - aperture*.69);
  float inside = 1. - smoothstep(-.004,.004,edge);
  return photo * (.26+1.15*inside) + vec3(.22)*exp(-120.*abs(edge));
}

void main() {
  vec2 q = (gl_FragCoord.xy - .5 * resolution) / min(resolution.x,resolution.y);
  float h = heightAt(q);
  float grain = fract(sin(dot(gl_FragCoord.xy,vec2(27.39,83.29))) * 42364.42) - .5;
  vec3 water = blackWater(q);
  vec3 image = vec3(0.);
  for (int i=0; i<8; i++) {
    if (chapters[i] > .001) image += chapters[i] * chapter(q,h,grain,i);
  }
  vec2 aperture = abs(q - vec2(.0,.10));
  float projection = (1.-smoothstep(.21,.44,aperture.y)) * (1.-smoothstep(.44,.89,aperture.x));
  float mid = dot(image,vec3(.22,.71,.07));
  image = mix(vec3(mid)*vec3(1.08,1.,.88), image, .43);
  vec3 color = water + image * projection * .8;
  float edge = 1. - smoothstep(.36,1.28,length(q*vec2(.66,.83)));
  gl_FragColor = vec4(vec3(.0025,.002,.0015) + color * edge, 1.);

}
`;

export function SpectralSurface({ value, mode, action }: { value: number; mode: SpectralMode; action: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const values = useRef({ value, mode });
  const interact = useRef<((x?: number, y?: number) => void) | null>(null);
  useEffect(() => { values.current = { value, mode }; }, [value, mode]);
  useEffect(() => { if (action) interact.current?.(); }, [action]);

  useEffect(() => {
    const element = canvas.current;
    const gl = element?.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!element || !gl) return;
    const program = gl.createProgram();
    if (!program) return;
    const shaders: WebGLShader[] = [];
    for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (shader) {
        shaders.push(shader);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteProgram(program);
      return;
    }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const index = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, 2, gl.FLOAT, false, 0, 0);
    const resolution = gl.getUniformLocation(program, "resolution");
    const adjustment = gl.getUniformLocation(program, "adjustment");
    const timeUniform = gl.getUniformLocation(program, "time");
    const pulseUniform = gl.getUniformLocation(program, "pulse");
    const pointerUniform = gl.getUniformLocation(program, "pointer");
    const chapterUniform = gl.getUniformLocation(program, "chapters[0]");
    const inputDrops = gl.getUniformLocation(program, "inputDrops[0]");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const drops: { x: number; y: number; at: number }[] = [];
    const valuesForGPU = new Float32Array(15);
    const weights = new Float32Array(MODES.length);
    weights[MODES.indexOf(values.current.mode)] = 1;
    const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
    let shown = values.current.value;
    let pulse = 0;
    let nextFrame = 0;
    const start = performance.now();
    let previous = start - 100;
    const render = (now: number) => {
      const elapsed = now - previous;
      if (elapsed >= 1000 / 30) {
        previous = now;
        const blend = reduced.matches ? 1 : 1 - Math.exp(-Math.min(150, elapsed) / 112);
        shown += (values.current.value - shown) * blend;
        pointer.x += (pointer.toX - pointer.x) * blend;
        pointer.y += (pointer.toY - pointer.y) * blend;
        const current = MODES.indexOf(values.current.mode);
        for (let i = 0; i < weights.length; i++) weights[i] += ((i === current ? 1 : 0) - weights[i]) * blend;
        const scale = Math.min(window.devicePixelRatio || 1, 1.4);
        const width = Math.max(1, Math.round(element.clientWidth * scale));
        const height = Math.max(1, Math.round(element.clientHeight * scale));
        if (element.width !== width || element.height !== height) { element.width = width; element.height = height; }
        gl.viewport(0, 0, width, height);
        gl.uniform2f(resolution, width, height);
        gl.uniform1f(timeUniform, reduced.matches ? 0 : (now - start) / 1000);
        gl.uniform1f(adjustment, shown);
        gl.uniform1f(pulseUniform, pulse);
        gl.uniform2f(pointerUniform, pointer.x, pointer.y);
        gl.uniform1fv(chapterUniform, weights);
        if (!reduced.matches) pulse *= Math.exp(-elapsed / 610);
        for (let i = 0; i < 5; i++) {
          const drop = drops[i];
          const offset = i * 3;
          valuesForGPU[offset] = drop?.x ?? 0;
          valuesForGPU[offset + 1] = drop?.y ?? 0;
          valuesForGPU[offset + 2] = drop ? (reduced.matches ? .27 : (now - drop.at) / 1000) : -1;
        }
        gl.uniform3fv(inputDrops, valuesForGPU);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      nextFrame = requestAnimationFrame(render);
    };
    interact.current = (x, y) => {
      pointer.toX = x ?? (pointer.toX > 0 ? -.31 : .31);
      pointer.toY = y ?? 0;
      pulse = 1;
      if (!["motion", "arrival"].includes(values.current.mode)) return;
      const latest = drops[0];
      const now = performance.now();
      if (latest && now - latest.at < 125 && Math.hypot(latest.x - pointer.toX, latest.y - pointer.toY) < .055) return;
      drops.unshift({ x: pointer.toX, y: pointer.toY, at: now });
      drops.length = Math.min(5, drops.length);
    };
    nextFrame = requestAnimationFrame(render);
    return () => {
      interact.current = null;
      cancelAnimationFrame(nextFrame);
      gl.deleteBuffer(buffer);
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    };
  }, []);

  const move = (event: PointerEvent<HTMLCanvasElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const unit = Math.min(bounds.width, bounds.height);
    if (unit) interact.current?.((event.clientX - bounds.left - bounds.width / 2) / unit, (bounds.top + bounds.height / 2 - event.clientY) / unit);
  };
  return <canvas ref={canvas} aria-hidden className="absolute inset-0 h-full w-full touch-none"
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
    onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event); }} />;
}
