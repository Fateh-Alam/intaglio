"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import "./StudioMotion.css";
import type { SpectralMode } from "./onboarding";

const MODES: readonly (SpectralMode | null)[] = [null, "edit", "masks", "grade", "motion", "exposure", "stock", "deliver"];

const vertex = `
attribute vec2 position;
void main() { gl_Position = vec4(position, 0., 1.); }
`;

const fragment = `
precision highp float;
uniform vec2 resolution, pointer;
uniform float adjustment, pulse, time, shotTime, travel;
uniform float chapters[8];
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
    float front = drop.z * .25;
    result += .32 * sin(64. * (d-front)) * exp(-27. * abs(d-front) - 1.15*drop.z);
  }
  return result;
}

// Two shallow swells carry the reflection across the water. The bright parts
// travel sideways while the crests advance toward the foreground.
float mirroredLight(vec2 p) {
  float phase = p.y*36. - time*2.4 + 2.1*sin(p.x*6.1 + time*.58);
  float crests = pow(.5+.5*cos(phase), 8.);
  float capillary = pow(.5+.5*cos(p.y*91. - time*4.8 + p.x*8.), 10.);
  float lane = p.y - .06*sin(p.x*5. - time*.78) - .03;
  float envelope = exp(-8.*abs(lane) - 2.5*abs(p.x+.10));
  return .004 + envelope * (.012 + .076*crests + .022*capillary);
}

// The distance and outward direction are carried together so light follows
// the shared surface even where the neck is almost pinched off.
vec3 oilBody(vec2 q, vec2 center, float radius, float phase) {
  vec2 p = (q-center) * vec2(1.,1.24);
  float distance = length(p);
  float angle = atan(p.y, p.x);
  float fold = .105*sin(angle*2. + phase - time*.36)
    + .048*sin(angle*3. - phase + time*.53);
  return vec3(distance-radius*(1.+fold), p/max(.001,distance));
}

vec3 joinOil(vec3 a, vec3 b, float width) {
  float t = clamp(.5 + .5*(b.x-a.x)/width, 0., 1.);
  return vec3(mix(b.x,a.x,t) - width*t*(1.-t), mix(b.yz,a.yz,t));
}

vec3 oilLight(vec2 p, vec3 surface, float swell) {
  float d = surface.x;
  if (d > .065) return vec3(0.);
  vec2 normal = surface.yz / max(.12,length(surface.yz));
  float rim = exp(-142.*abs(d));
  float innerLip = exp(-245.*abs(d+.006));
  float interior = 1.-smoothstep(-.019,-.004,d);
  float phase = dot(p,vec2(27.,-36.)) - time*2.65 + 1.4*sin(p.y*14.+time*.62);
  float glint = pow(.5+.5*cos(phase), 6.);
  float rake = pow(max(0.,.50-.47*normal.y+.16*normal.x), 2.);
  float thickness = 415. + 90.*sin(phase*.57) + 2600.*d;
  vec3 interference = .5-.5*cos(6.283185*thickness / vec3(656.,546.,456.));
  vec3 copper = mix(vec3(.79,.48,.29),interference,.12);
  vec3 refracted = vec3(
    mirroredLight(p+normal*.022),
    mirroredLight(p+normal*.034),
    mirroredLight(p+normal*.045)
  );
  return refracted*vec3(.82,.67,.55)*(rim*.85+interior*.30)
    + copper*rim*(.11 + .15*rake + .16*glint + .14*abs(swell))
    + vec3(.74,.59,.43)*innerLip*(.025+.079*rake*glint);
}

vec3 blackWater(vec2 q) {
  float wave = ripple(q);
  float front = length((q - vec2(-.53,.16))*vec2(1.,1.56));
  float cycle = mod(time+.88, 6.4);
  float crest = front - cycle*.225;
  float swell = sin(56.*crest) * exp(-26.*abs(crest)) * exp(-.69*cycle);
  vec2 p = q + vec2(wave*.095, wave*.125 + swell*.011);
  vec3 water = mirroredLight(p) * vec3(.53,.46,.39);
  water += pow(max(0., swell), 2.) * vec3(.10,.075,.048);

  float orbit = time * (6.283185 / 18.);
  float approach = .5+.5*cos(orbit-1.9);
  float separation = .537-.250*approach*approach;
  vec2 current = vec2(-.065+.031*sin(orbit), .183+.015*sin(orbit+.46));
  vec2 axis = vec2(cos(.20*sin(orbit)-.09), sin(.20*sin(orbit)-.09));
  vec2 large = current-axis*separation*.53;
  vec2 middle = current+axis*separation*.47;
  float orbitSmall = .5+.5*cos(orbit-2.26);
  float smallGap = .239-.114*orbitSmall*orbitSmall;
  vec2 small = middle + smallGap * vec2(cos(orbit-.62), sin(orbit-.62));
  vec3 primary = oilBody(p,large,.212+adjustment*.052,.65);
  vec3 secondary = oilBody(p,middle,.121+.006*sin(orbit+1.7),3.05);
  vec3 satellite = oilBody(p,small,.039+.003*sin(orbit+.5),4.6);
  vec3 surface = joinOil(joinOil(primary,secondary,.091),satellite,.046);
  surface.x += swell*.012;
  return water+oilLight(p,surface,swell);
}

float coastline(float x, float phase) {
  return .086 + .061*sin(5.65*x+phase) + .033*sin(14.3*x+phase*.9)
    + .012*sin(31.*x-phase) + .004*sin(88.*x+phase);
}

vec3 landscape(vec2 q) {
  vec3 sky = mix(vec3(.23,.19,.164),vec3(.039,.047,.049),smoothstep(-.06,.40,q.y));
  vec2 moon = q-vec2(.22,.164);
  float distance = length(moon);
  sky += vec3(.26,.17,.104)*(1.-smoothstep(.027,.030,distance));
  sky += vec3(.089,.049,.024)*exp(-25.*distance);

  float farRidge = smoothstep(-.004,.004,coastline(q.x+ .06,2.2)+.024-q.y);
  float nearRidge = smoothstep(-.003,.003,coastline(q.x-.08,5.1)-.025-q.y);
  sky = mix(sky,vec3(.087,.093,.085),farRidge*.84);
  sky = mix(sky,vec3(.031,.038,.038),nearRidge);

  vec2 mirror = q+vec2(.0,-.020);
  mirror.x += .015*sin(mirror.y*100. + time*.42);
  float streaks = pow(.5+.5*sin(mirror.y*91.+1.6*sin(mirror.x*33.)+time*.69),5.);
  float lightPath = exp(-11.*abs(mirror.x-.22) - 5.*abs(mirror.y));
  vec3 water = mix(vec3(.025,.032,.034),vec3(.075,.062,.051),exp(-11.*abs(mirror.y)));
  water += vec3(.14,.084,.045)*lightPath*streaks;
  return mix(water,sky,smoothstep(-.005,.019,q.y));
}

vec3 chapter(vec2 q, float h, float n, int index) {
  vec3 base = spectrumAt(h, 190. + h*990.);
  vec3 photo = landscape(q);
  if (index == 0) {
    vec2 roll = (q+vec2(.444,.177))/vec2(.888,.354);
    if (any(lessThan(roll,vec2(0.))) || any(greaterThan(roll,vec2(1.)))) return vec3(.023,.020,.017);
    vec2 grid = roll*vec2(3.,2.);
    vec2 cell = fract(grid)-.5;
    vec2 card = floor(grid);
    float mount = 1.-smoothstep(.45,.47,max(abs(cell.x),abs(cell.y)));
    float photoArea = 1.-smoothstep(.37,.39,max(abs(cell.x),abs(cell.y-.026)*1.15));
    vec2 scan = vec2(.19*sin(shotTime*.72), .13*cos(shotTime*.72)) + pointer*.62;
    float head = exp(-5.5*length(q - scan - vec2(0.,adjustment-.5)));
    vec3 thumbnail = landscape(cell*vec2(.84,.48)+vec2(card.x*.084, card.y*.063)-vec2(.072,.026));
    thumbnail *= .66+.55*head + .12*card.y;
    vec3 frame = mix(vec3(.075,.066,.052)*(1.+.5*head),thumbnail,photoArea);
    return mix(vec3(.022,.018,.014),frame,mount);
  }
  if (index == 1) {
    float split = (adjustment-.5)*1.55 + .09*sin(shotTime*1.26) + .82*pointer.x;
    float wipe = smoothstep(split-.007, split+.007, q.x);
    return mix(pow(photo,vec3(1.21)), photo * vec3(1.33,1.05,.91) + .038, wipe) + vec3(.24)*exp(-180. * abs(q.x-split));
  }
  if (index == 2) {
    float mask = 1. - smoothstep(.09,.1+adjustment*.34,length(q-pointer-vec2(.08*sin(shotTime*1.28), .04*sin(shotTime*1.78))));
    vec3 lifted = photo * vec3(1.2,1.35,1.49) + .09;
    return mix(photo, lifted, mask) + vec3(.18,.27,.36) * 4.*mask*(1.-mask)*pulse;
  }
  if (index == 3) {
    float separation = clamp(adjustment * (1. + .20*sin(shotTime*1.23) + .28*pulse) + .70*pointer.x, .04, 1.);
    float tone = dot(photo,vec3(.22,.71,.07));
    vec3 graded = photo * mix(vec3(.86,.99,1.24),vec3(1.6,1.12,.79),smoothstep(.04,.4,tone)*separation);
    float trace = exp(-177.*abs(q.y + .142 - .258*pow(clamp((q.x+.41)/.82,0.,1.),1.+1.55*separation)));
    return mix(photo,graded,adjustment) + trace*vec3(.28,.196,.134);
  }
  if (index == 4) {
    float movingFilm = h + ripple(q) + .035*sin(q.y*15. - shotTime*3.9);
    return spectrumAt(movingFilm, 170. + max(.015,movingFilm) * (840. + adjustment*1080.));
  }
  if (index == 5) {
    vec2 sheet = q - pointer*.52 - vec2(.12+.12*sin(shotTime*1.32), .07+.05*sin(shotTime*1.02));
    float layer = .43 + .32*sin(3.8*sheet.y+1.5*cos(4.2*sheet.x));
    vec3 extra = spectrumAt(layer, 182. + layer*1310.);
    float boundary = 1. - smoothstep(.48,.65,length(sheet*vec2(.81,1.)));
    return mix(base, 1.-(1.-base)*(1.-extra*.84), adjustment*boundary);
  }
  if (index == 6) {
    float sweep = exp(-7.*abs(q.x-pointer.x-.25*pulse-.19*sin(shotTime*1.34)));
    float exposure = dot(base,vec3(.21,.72,.07));
    vec3 shaped = base * mix(vec3(.72,.92,1.1),vec3(1.05,.84,.73), exposure*.8+.17);
    shaped += n * (.03+adjustment*.16) * (.22+.78*(1.-exposure));
    return mix(base, shaped, adjustment) + .045*sweep*adjustment;
  }
  vec2 frame = abs(q - pointer*.075);
  float aperture = mix(.23,.49,adjustment) + .030*sin(shotTime*1.35) + .19*pointer.y;
  float edge = max(frame.x*.75 - aperture, frame.y - aperture*.69);
  float inside = 1. - smoothstep(-.004,.004,edge);
  return photo * (.26+1.15*inside) + vec3(.22)*exp(-120.*abs(edge));
}

void main() {
  vec2 q = (gl_FragCoord.xy - .5 * resolution) / min(resolution.x,resolution.y);
  vec3 water = blackWater(q);
  vec3 color = water;
  vec2 gate = q - vec2(-travel*.15,.145);
  vec2 aperture = abs(gate);
  float shift = abs(travel)*2.;
  float frame = max(aperture.x-.50, aperture.y-.236*(1.-shift*.65));
  float vignette = 1.-smoothstep(-.062,.006,frame);
  if (vignette > .002) {
    float h = heightAt(gate);
    float grain = fract(sin(dot(gl_FragCoord.xy,vec2(27.39,83.29))) * 42364.42) - .5;
    vec3 image = vec3(0.);
    float exposure = 0.;
    for (int i=0; i<8; i++) {
      if (chapters[i] > .001) {
        image += chapters[i] * chapter(gate,h,grain,i);
        exposure += chapters[i];
      }
    }
    float mid = dot(image,vec3(.22,.71,.07));
    image = mix(vec3(mid)*vec3(1.08,1.,.88), image, .35);
    color = water*(1.-.96*exposure*vignette) + image*vignette*(1.04-.61*shift);
    color += vec3(.093,.069,.046)*exp(-205.*abs(frame+.006))*exposure*(1.-shift);
  }
  float edge = 1. - smoothstep(.36,1.28,length(q*vec2(.66,.83)));
  gl_FragColor = vec4(vec3(.0025,.002,.0015) + color * edge, 1.);

}
`;

export function SpectralSurface({ value, mode, action, travel }: { value: number; mode: SpectralMode; action: number; travel: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fallbackRipple = useRef<HTMLDivElement>(null);
  const rippleAnimation = useRef<Animation>(null);
  const [contextRevision, setContextRevision] = useState(0);
  const values = useRef({ value, mode, travel });
  const interact = useRef<((x?: number, y?: number) => void) | null>(null);
  useEffect(() => { values.current = { value, mode, travel }; }, [value, mode, travel]);
  const disturb = (x?: number, y?: number, left = .5, top = .46) => {
    if (canvas.current?.hasAttribute("data-live")) {
      interact.current?.(x, y);
      return;
    }
    const ring = fallbackRipple.current;
    if (!ring) return;
    ring.style.left = `${left * 100}%`;
    ring.style.top = `${top * 100}%`;
    rippleAnimation.current?.cancel();
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rippleAnimation.current = ring.animate(reduced ? [
      { opacity: .55, transform: "translate(-50%, -50%) scale(.5)" },
    ] : [
      { opacity: .7, transform: "translate(-50%, -50%) scale(.06)" },
      { opacity: .34, transform: "translate(-50%, -50%) scale(.56)" },
      { opacity: 0, transform: "translate(-50%, -50%) scale(1)" },
    ], { duration: reduced ? 0 : 1450, fill: "forwards" });
  };
  useEffect(() => {
    if (action) disturb();
  }, [action]);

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
    const shotTime = gl.getUniformLocation(program, "shotTime");
    const pulseUniform = gl.getUniformLocation(program, "pulse");
    const pointerUniform = gl.getUniformLocation(program, "pointer");
    const chapterUniform = gl.getUniformLocation(program, "chapters[0]");
    const inputDrops = gl.getUniformLocation(program, "inputDrops[0]");
    const slide = gl.getUniformLocation(program, "travel");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const drops: { x: number; y: number; at: number }[] = [];
    const valuesForGPU = new Float32Array(15);
    const weights = new Float32Array(MODES.length);
    let current = MODES.indexOf(values.current.mode);
    if (current >= 0) weights[current] = 1;
    const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
    let shown = values.current.value;
    let travel = 0;
    let pulse = 0;
    let nextFrame = 0;
    const start = performance.now();
    let shotStart = 0;
    let previous = start - 100;
    let live = false;
    const render = (now: number) => {
      const elapsed = now - previous;
      if (elapsed >= 1000 / 30 - 1) {
        previous = now;
        const blend = reduced.matches ? 1 : 1 - Math.exp(-Math.min(150, elapsed) / 112);
        shown += (values.current.value - shown) * blend;
        travel += (values.current.travel - travel) * blend;
        pointer.x += (pointer.toX - pointer.x) * blend;
        pointer.y += (pointer.toY - pointer.y) * blend;
        const time = Math.max(0, (now - start) / 1000);
        const next = MODES.indexOf(values.current.mode);
        if (current !== next) {
          current = next;
          shotStart = time;
        }
        for (let i = 0; i < weights.length; i++) weights[i] += ((i === current ? 1 : 0) - weights[i]) * blend;
        // The moving specular highlights are soft. Limit the number of fragments
        // rather than drawing at full Retina resolution throughout the walkthrough.
        const longest = Math.max(1, element.clientWidth, element.clientHeight);
        const scale = Math.min(window.devicePixelRatio || 1, 1.35, 1600 / longest);
        const width = Math.max(1, Math.round(element.clientWidth * scale));
        const height = Math.max(1, Math.round(element.clientHeight * scale));
        if (element.width !== width || element.height !== height) { element.width = width; element.height = height; }
        gl.viewport(0, 0, width, height);
        gl.uniform2f(resolution, width, height);
        gl.uniform1f(timeUniform, reduced.matches ? 0 : time);
        gl.uniform1f(shotTime, reduced.matches ? 0 : time - shotStart);
        gl.uniform1f(slide, reduced.matches ? 0 : travel);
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
        if (!live && !gl.isContextLost()) {
          live = true;
          element.setAttribute("data-live", "");
        }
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
    const onLost = (event: Event) => {
      event.preventDefault();
      element.removeAttribute("data-live");
      cancelAnimationFrame(nextFrame);
    };
    const onRestored = () => setContextRevision((value) => value + 1);
    element.addEventListener("webglcontextlost", onLost);
    element.addEventListener("webglcontextrestored", onRestored);
    nextFrame = requestAnimationFrame(render);
    return () => {
      interact.current = null;
      element.removeAttribute("data-live");
      element.removeEventListener("webglcontextlost", onLost);
      element.removeEventListener("webglcontextrestored", onRestored);
      cancelAnimationFrame(nextFrame);
      gl.deleteBuffer(buffer);
      shaders.forEach((shader) => gl.deleteShader(shader));
      gl.deleteProgram(program);
    };
  }, [contextRevision]);

  const move = (event: PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    const unit = Math.min(bounds.width, bounds.height);
    if (!unit) return;
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    disturb((x - bounds.width / 2) / unit, (bounds.height / 2 - y) / unit, x / bounds.width, y / bounds.height);
  };

  return <div aria-hidden className="absolute inset-0 touch-none" data-testid="onboarding-water"
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); move(event); }}
    onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) move(event); }}>
    <canvas ref={canvas} className="etch-water-canvas absolute inset-0 h-full w-full" />
    <div className="etch-water-fallback absolute inset-0">
      {[
        { x: "32%", y: "36%", diameter: "39vmin", duration: "4.4s", delay: "-1.1s" },
        { x: "64%", y: "44%", diameter: "23vmin", duration: "5.7s", delay: "-3.4s" },
        { x: "76%", y: "51%", diameter: "9vmin", duration: "3.6s", delay: "-2.6s" },
      ].map(({ x, y, diameter, duration, delay }) => <div key={x} className="etch-oil-fallback"
        style={{ "--x": x, "--y": y, "--diameter": diameter, "--duration": duration, "--delay": delay } as CSSProperties} />)}
      <div ref={fallbackRipple} className="etch-water-ripple" />
    </div>
  </div>;
}
