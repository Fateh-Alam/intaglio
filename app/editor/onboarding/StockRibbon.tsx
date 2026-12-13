"use client";

import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { IntaglioRenderer } from "../render/IntaglioRenderer";
import { markPhotoTexture } from "../render/sourceTexture";
import { shotSettings } from "./shots";
import { useEffect, useRef } from "react";
import * as THREE from "three";

// One small ink plate. Lettering stays registered with the curved stock,
// including the maker's engraving as the inspection glass tilts into view.
function edgeInk() {
  const paper = document.createElement("canvas");
  paper.width = 512;
  paper.height = 256;
  const g = paper.getContext("2d");
  if (g) {
    g.fillStyle = "white";
    g.font = "bold 43px monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const names = [0, 1, 2].map(i => {
      const id = shotSettings("film", (i + .5) / 3).filmEmulation;
      return FILM_EMULATIONS.find(f => f.id === id)?.name.toUpperCase() ?? "";
    });
    [...names, "S I L V E R G R A I N"].forEach((label, i) => {
      g.fillText(label, 256, i * 64 + 34, 482);
    });
  }
  return new THREE.CanvasTexture(paper);
}

// The film is a continuous surface. Arc length, not screen x, determines
// where the next frame begins, so the sprockets stay in register on a bend.
const stripVertex = /* glsl */ `
uniform float time;
uniform float roll;
uniform float bend;
varying vec2 film;
varying vec3 point;
varying vec3 normalV;

vec3 surface(float s, float y) {
  float a = s / bend;
  float twist = .26 * sin(.54*s + .39*time) + .1 * sin(.94*s - .18*time);
  vec3 radial = vec3(sin(a), 0., cos(a));
  vec3 center = radial * bend - vec3(0., 0., bend);
  center.y = .54 * (sin(.65*s + .32*time) - sin(.32*time));
  vec3 up = vec3(0., cos(twist), 0.) + radial*sin(twist);
  vec3 p = center + y * up;
  p.xy = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p.xy;
  return p;
}

void main() {
  film = position.xy;
  vec3 p = surface(film.x, film.y);
  vec3 dx = surface(film.x+.005, film.y)-p;
  vec3 dy = surface(film.x, film.y+.005)-p;
  normalV = normalize(normalMatrix*cross(dx,dy));
  vec4 mv = modelViewMatrix * vec4(p,1.);
  point = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const stripFragment = /* glsl */ `
uniform sampler2D ink;
uniform sampler2D coolPlate;
uniform sampler2D silverPlate;
uniform sampler2D goldPlate;
uniform sampler2D liveFrame;
uniform sampler2D original;
uniform sampler2D blueHour;
uniform sampler2D aurora;
uniform float time;
uniform float travel;
uniform float distanceZ;
uniform float hasLive;
uniform float hasProofs;
uniform vec2 size;
varying vec2 film;
varying vec3 point;
varying vec3 normalV;

// Use the same sRGB texture as the development passes. The strip works
// in display values, so re-encode the raw sample after linear filtering.
vec3 bare(vec2 uv) {
  return sRGBTransferOETF(texture2D(original,uv)).rgb;
}

float box(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p)-halfSize+r;
  return min(max(q.x,q.y),0.) + length(max(q,vec2(0.))) - r;
}

float hash(vec2 p) {
  vec3 q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  float x = film.x/2.56 + travel;
  float frame = floor(x+.5);
  float lead = 1.-smoothstep(.30,.85,abs(frame-travel));
  vec2 local = vec2((fract(x+.5)-.5)*2.56, film.y);
  float y = abs(local.y);
  float aa = clamp(fwidth(film.y)*.85,.001,.035);
  float windowD = box(local, vec2(1.184,1.48), .044);
  float hole = box(vec2((fract(x*7.)-.5)*2.56/7.,y-1.711),vec2(.094,.070),.019);
  if (hole < -aa) discard;

  vec3 n = normalize(normalV);
  vec3 eye = normalize(-point);
  float cosine = abs(dot(n,eye));
  float rim = pow(1.-cosine, 3.);
  vec3 light = reflect(-eye,n);
  float softbox = exp(-pow(abs(light.x+.56+.12*sin(time*.49))*4.,2.))*.9
                + exp(-pow(abs(light.x-.7)*7.,2.))*.65;
  float glint = exp(-pow(abs(light.y-.18+.12*sin(time*.63)+light.x*.2)*17.,2.));
  float backlit = smoothstep(.025,.83,abs(n.x));
  vec3 orange = vec3(1.,.28,.087);
  vec3 ivory = vec3(1.,.906,.747);

  // Dark amber acetate with a warm, translucent rebate and a rolled lip.
  vec3 body = vec3(.102,.062,.06) + orange*(.072+.19*backlit);
  body += ivory*(.126*softbox + .06*glint + .11*rim);
  body += orange * (.6*smoothstep(1.74,1.87,y)+.21*smoothstep(1.445,1.64,y));
  body += ivory * (.46*smoothstep(1.874-aa,1.884,y));
  body += orange * .52*(1.-smoothstep(.002,.006+aa,abs(y-1.547)));
  float register = box(vec2(abs(local.x)-1.233,y-1.70),vec2(.014,.109),.005);
  body = mix(body, ivory, .85*(1.-smoothstep(-aa,aa,register)));
  // Tiny edge codes and the single vermilion leader between exposures.
  float stock = mod(frame+1.,3.);
  // Film identifier is printed into the lip of each exposure.
  if (local.y>1.776 && abs(local.x)<.66) {
    float row = time<5. ? stock : 3.;
    vec2 code = vec2(.5+local.x/1.30, .875-.25*row+(local.y-1.826)*1.66);
    body = mix(body,vec3(.105,.043,.021),texture2D(ink,code).a);
  }
  float bars = step(.38,hash(vec2(floor(x*125.),frame)));
  if (local.y < -1.556 && local.y > -1.603 && abs(local.x) < .72)
    body = mix(body,ivory,bars*.76);
  if (lead > 0.) {
    float gate = box(vec2(abs(local.x)-1.226,local.y),vec2(.018,1.48),.015);
    // The vermilion gate snaps home on the clicks. On the last plate
    // the gate picks up the same cool-to-warm halo as the custom stock.
    vec3 lamp = time>20. && time<22.5 ? vec3(.44,.75,1.) : orange;
    body = mix(body,lamp,.96*lead*(1.-smoothstep(-aa,aa,gate)));
    float indexY = time<5. ? 1.18-.25*stock : 1.48-2.96*smoothstep(5.,10.,time);
    float arrow = max(abs(local.y-indexY)*1.45-(abs(local.x)-1.18),abs(local.x)-1.262);
    body = mix(body,ivory,lead*(1.-smoothstep(-aa,aa,arrow)));
  }
  body += ivory*(1.-smoothstep(.002,.017+aa,abs(hole)))*(.32+.28*sign(film.y)*(y>1.711?1.:-1.));
  body += ivory*(1.-smoothstep(.0,.011+aa,abs(windowD)))*.42;

  if (windowD < aa) {
    vec2 uv = local / vec2(2.368,2.96) + .5;
    vec3 pic = vec3(0.);
    // Three emulsions, one negative. Feed the chosen frame into the gate.
    if (time < 5.35) {
      if (hasProofs<.5) pic=bare(uv);
      else if (stock==0.) pic=texture2D(coolPlate,uv).rgb;
      else if (stock==1.) pic=texture2D(silverPlate,uv).rgb;
      else pic=texture2D(goldPlate,uv).rgb;
      pic *= .86+.14*lead;
    }
    if (time >= 5. && lead < 1.) {
      vec3 prior=pic;
      vec2 wide = vec2(.5+(uv.x-.5)*.53,uv.y);
      float idx = mod(frame,3.);
      if (idx==1.) pic = texture2D(blueHour,wide).rgb;
      else if (idx==2.) pic = texture2D(aurora,wide).rgb;
      else {
        pic = bare(uv);
        float luma=dot(pic,vec3(.21,.72,.07));
        pic = mix(vec3(.062,.066,.08),ivory,luma);
      }
      pic = mix(prior,pic*.65,smoothstep(5.,5.35,time));
    }
    if (time >= 5. && lead > 0.) {
      vec3 grade = hasLive>.5 ? texture2D(liveFrame,uv).rgb : bare(uv);
      // With the recipe dial, a narrow sliver of the original stays ahead
      // of the advancing grade so the change is visible on the same frame.
      if (time < 10.) {
        float edge=1.51-3.02*smoothstep(5.,10.,time);
        float dy=local.y-edge;
        grade=mix(bare(uv),grade,smoothstep(-.035,.035,dy));
        grade+=ivory*.50*(1.-smoothstep(.001,.01+aa,abs(dy)));
        grade+=orange*.18*exp(-abs(dy)*14.);
      }
      pic = mix(pic,grade,lead*smoothstep(5.,5.35,time));
      // The shoulder compresses bright steps into a shorter range.
      // Display the same shoulder and gamma as the live tone study.
      if (time>10. && time<15. && lead>.99 && local.y>.46 && local.y<.97) {
        float p=smoothstep(10.,15.,time);
        float row=smoothstep(10.42,11.24,time)*(1.-smoothstep(13.9,14.72,time));
        vec2 v=local-vec2(0.,.76-.08*row);
        float tick=floor((v.x+.87)/.145);
        float unit=(tick+.5)/12.;
        float value=clamp(.18+unit*1.62,.18,1.8);
        float outValue=.18+(value-.18)/(1.+(.95*1.25*1.25*p)*(value-.18));
        outValue=1.055*pow(outValue,(1.25-.43*p)/2.4)-.055;
        float holder=box(v,vec2(.93,.16),.047);
        float chip=box(vec2(v.x+.87-.145*(tick+.5),v.y),vec2(.068,.086),.008);
        float cell=1.-smoothstep(-aa,aa,max(chip,abs(v.x)-.87));
        vec3 chart=mix(vec3(.06,.052,.05),vec3(outValue),cell);
        float needle=abs(v.x-(p-.5)*1.74)+abs(v.y+.121);
        chart=mix(chart,orange,1.-smoothstep(.03,.03+aa,needle));
        pic*=1.-.36*row*(1.-smoothstep(0.,.058,holder+.012));
        pic=mix(pic,chart,row*(1.-smoothstep(-aa,aa,holder)));
      }
    }
    // The glass travels from the bright wall into the green paint. Inside
    // the ring, sample the actual grain pass. Outside, leave the stock bare.
    if (time > 15. && time < 20. && lead > .9) {
      float f = smoothstep(15.12,15.76,time)*(1.-smoothstep(19.18,19.92,time));
      float track = smoothstep(15.06,19.55,time);
      vec2 centre = vec2(.04+.23*track, .31-.53*track);
      vec2 v = local-centre;
      float radius = .90-.06*f;
      float d = length(v)/radius;
      vec2 nuv = (.5+centre/vec2(2.368,2.96))+v/vec2(2.368,2.96)*(.70+.16*d*d);
      vec3 wet = hasLive>.5 ? texture2D(liveFrame,nuv).rgb : bare(nuv);
      vec3 dry = bare(uv);
      float inner=.794;
      float pixel=aa/radius;
      float shadow=length(v+vec2(.035,.054))/radius;
      vec3 glass=dry*(.31+.49*smoothstep(1.,1.13,shadow));
      float flare=abs(v.y-.35*v.x-.35+track*.48);
      wet+=vec3(.085,.105,.125)*(pow(smoothstep(-.17,.93,v.y-v.x),3.)+.47*exp(-flare*14.));
      wet*=1.-.35*smoothstep(.68,inner,d);
      glass=mix(glass,wet,1.-smoothstep(inner-pixel,inner+pixel,d));
      if(d>inner-pixel && d<1.+pixel){
        float angle=atan(v.x,v.y);
        float bevel=.5+.5*cos(angle+.67-.37*track);
        float turn=angle-.71*track;
        float tick=turn*15.278875;
        float tics=abs(fract(tick+.5)-.5);
        float major=1.-step(.5,mod(floor(tick+.5),4.));
        vec3 metal=mix(vec3(.04,.034,.046),vec3(.24,.21,.19),bevel);
        float cutout=abs(d-.869+.008*major)-(.018+.008*major);
        metal=mix(metal,ivory,(1.-smoothstep(.03,.105,tics))*(1.-smoothstep(-pixel,pixel,cutout))*.92);
        // Knurled, rolled edge with a counter-rotating engraved scale.
        if(d>.895) {
          float groove=.5+.5*cos(turn*144.);
          float lip=.5+.5*cos((d-.926)*55.);
          metal=orange*(.35+.46*bevel+.29*lip);
          if(d>.946 && d<.99)metal*=.61+.51*groove;
          if(abs(angle)<.58 && d<.949) {
            vec2 label=vec2(.5+angle*.87,.125+(d-.922)*3.15);
            metal=mix(metal,vec3(.085,.026,.01),texture2D(ink,label).a);
          }
        }
        float rimD=min(abs(d-.808),min(abs(d-.896),abs(d-.944)));
        metal+=ivory*(.25+.46*bevel)*(1.-smoothstep(.001,.004+pixel,rimD));
        float notch=abs(angle)*.96-(d-.813)*.52;
        if(d<.895)metal=mix(metal,orange,1.-smoothstep(-pixel,pixel,notch));
        glass=mix(glass,metal,smoothstep(inner-pixel,inner+pixel,d)*(1.-smoothstep(1.-pixel,1.+pixel,d)));
      }
      pic=mix(pic,glass,f);
    }
    // A diffuse reflection grazes the emulsion only at oblique angles.
    pic += vec3(.80,.87,1.)*(.065*softbox + .037*glint + .20*rim);
    body = mix(body,pic,1.-smoothstep(-aa,aa,windowD));
  }
  vec2 screen = gl_FragCoord.xy/size;
  float fog = clamp((-point.z-distanceZ-.55)*.135,0.,.86);
  body = mix(body,vec3(.072,.061,.073),fog);
  body += (hash(gl_FragCoord.xy)-.5)*.016;
  // Keep text on the near left legible when the film winds across it.
  body *= 1.-.80*(1.-smoothstep(.04,.55,screen.x))*(1.-smoothstep(.12,.82,screen.y));
  // Smooth the outer cut and the perforations in the same pass. No
  // multisample framebuffer is required for a full-window sheet of film.
  gl_FragColor = vec4(body,smoothstep(-aa,aa,hole)*(1.-smoothstep(1.9-2.*aa,1.9,y)));
}`;

const studioFragment = /* glsl */ `
uniform float time;
uniform vec2 size;
varying vec2 vUv;
void main(){
  vec2 p = vUv-.5;
  p.x *= size.x/size.y;
  float key = length((p-vec2(.29+.16*sin(.42*time),.24))*vec2(.91,1.3));
  vec3 color = vec3(.071,.069,.081)+vec3(.142,.13,.128)*exp(-key*key*2.2);
  float flare = length((p-vec2(.76+.12*cos(.31*time),-.29))*vec2(.86,1.04));
  color += vec3(.47,.112,.026)*exp(-5.*flare*flare);
  float shadow = length((p-vec2(.24,-.38))*vec2(.94,7.));
  color *= 1.-.75*exp(-shadow*shadow*2.);
  color += .009*(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5);
  gl_FragColor = vec4(color,1.);
}`;

// Seconds, lens distance, roll, curvature radius, frame centre (screen units).
// Follow through a turn, track the grade, descend to the grain, then ascend.
const poses = [
  [-.65, 4.6, .56, 5, .50, .49],
  [0, 5.1, .41, 4.6, .54, .49],
  [1.65, 8.65, .14, 5.6, .61, .51],
  [4.15, 8.3, .06, 6, .61, .53],
  [5.3, 5.8, -.18, 5.7, .64, .51],
  [8.7, 4.55, -.10, 7.6, .63, .54],
  [10.4, 6.25, .14, 5.4, .68, .55],
  [12.7, 5.7, .08, 5.6, .63, .56],
  [14.6, 3.95, -.06, 7.9, .59, .58],
  [16.25, 4.65, .045, 10, .585, .46],
  [18.35, 4.4, .01, 11, .57, .52],
  [20.2, 5.3, -.2, 6.3, .60, .49],
  [22.9, 7.65, -.22, 5.2, .66, .52],
  [25, 4.5, .025, 6.8, .61, .54],
];

function ease(a: number, b: number, t: number) {
  const x = Math.max(0, Math.min(1, (t-a)/(b-a)));
  return x*x*(3-2*x);
}

function pose(time: number) {
  const i = Math.max(0, poses.findLastIndex(v => v[0] <= time));
  const a = poses[i], b = poses[i+1];
  if (!b) return a;
  // Tangents along the path keep the camera travelling through each pose.
  const prev = poses[i-1] ?? a;
  const next = poses[i+2] ?? b;
  const duration = b[0]-a[0];
  const t = Math.max(0,(time-a[0])/duration);
  return a.map((v,j) => {
    const slopeA = (b[j]-prev[j])/(b[0]-prev[0]);
    const slopeB = (next[j]-v)/(next[0]-a[0]);
    return v+(b[j]-v)*t*t*(3-2*t) + duration*t*(1-t)*((1-t)*slopeA-t*slopeB);
  });
}

// A tiny rebound as each sprocket catches the next tooth.
function advance(t: number, centre: number, half: number) {
  const x = (t - centre) / half;
  return ease(-1, 1, x) + .029 * ease(.55, 1, x) * (1 - ease(1, 1.8, x));
}

export function StockRibbon({ time }: { time: number }) {
  const surface = useRef<HTMLCanvasElement>(null);
  const paint = useRef<((s: number) => void) | null>(null);
  useEffect(() => {
    const canvas = surface.current!;
    const source = canvas.closest(".op")?.querySelector<HTMLCanvasElement>('[data-testid="first-light-engine"]');
    if (!source) return;
    const gl = canvas.getContext("webgl2", { alpha:true, antialias:false, powerPreference:"low-power" });
    if (!gl) return;
    const renderer = new THREE.WebGLRenderer({ canvas, context:gl, alpha:true });
    const camera = new THREE.PerspectiveCamera(36,1,.08,80);
    const scene = new THREE.Scene();
    const live = new THREE.CanvasTexture(source);
    live.generateMipmaps = false;
    live.minFilter = THREE.LinearFilter;
    const size = new THREE.Vector2();
    const ink = edgeInk();
    let dead = false, pending = 0, seconds = 0;
    let revision: string | undefined, lastCopy = -Infinity;
    let resized = true, portrait = false;
    const loader = new THREE.TextureLoader();

    // Prepare under the opening or on a direct seek. Spread both shaders,
    // image uploads and the three Intaglio developments across frames.
    const jobs: (() => void)[] = [];
    let preparing = 0;
    function prepare() {
      preparing = 0;
      if (dead) return;
      jobs.shift()?.();
      if (jobs.length) preparing = requestAnimationFrame(prepare);
      else refresh();
    }
    function queue(...steps: (() => void)[]) {
      jobs.push(...steps);
      if (!preparing) preparing = requestAnimationFrame(prepare);
    }

    const plates: THREE.WebGLRenderTarget[] = [];
    let engine: IntaglioRenderer | undefined;
    function releaseProofs() {
      engine?.dispose();
      engine = undefined;
    }

    let loaded = false, requested = false;
    function requestProofs() {
      if (requested || !loaded || seconds >= 5.35) return;
      requested = true;
      const slots = [uniforms.coolPlate, uniforms.silverPlate, uniforms.goldPlate];
      queue(
        () => { engine = new IntaglioRenderer(); },
        ...slots.map((slot, i) => () => {
          if (!engine) return;
          const width = 448, height = 560;
          const target = new THREE.WebGLRenderTarget(width, height, {depthBuffer:false});
          plates.push(target);
          try {
            const settings = {...DEFAULT_SETTINGS,...shotSettings("film",(i+.5)/3)};
            engine.render({ renderer, settings, sourceTexture:original, width, height, target });
            slot.value = target.texture;
            if (i===slots.length-1) uniforms.hasProofs.value = 1;
          } catch {
            // Leave all three slots on the ungraded plate if development fails.
            for (const proof of slots) proof.value = original;
            releaseProofs();
          } finally {
            renderer.setRenderTarget(null);
          }
        }),
        releaseProofs
      );
    }
    const original: THREE.Texture = loader.load("/demo.jpg", texture => {
      if (dead) return;
      loaded = true;
      markPhotoTexture(texture);
      // Upload the 5 MP negative once for the proofs and the loupe.
      queue(() => renderer.initTexture(texture));
      requestProofs();
    });
    const uniforms = {
      time:{value:0}, roll:{value:0}, bend:{value:5}, distanceZ:{value:6},
      size:{value:size}, travel:{value:0}, hasLive:{value:0}, hasProofs:{value:0}, ink:{value:ink},
      coolPlate:{value:original},silverPlate:{value:original},goldPlate:{value:original},
      // A CanvasTexture starts dirty. Do not bind it (and therefore do not
      // copy the other context) until the first actual recipe frame.
      liveFrame:{value:original}, original:{value:original},
      blueHour:{value:original}, aurora:{value:original},
    };
    const blueHour = loader.load("/samples/blue-hour.png", texture=>{
      if (!dead) queue(() => { renderer.initTexture(texture); uniforms.blueHour.value=texture; });
    });
    const aurora = loader.load("/samples/aurora.jpg", texture=>{
      if (!dead) queue(() => { renderer.initTexture(texture); uniforms.aurora.value=texture; });
    });
    const studio = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({
      uniforms, fragmentShader:studioFragment, depthWrite:false, depthTest:false,
      vertexShader:"varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}",
    }));
    studio.frustumCulled=false;
    studio.renderOrder=-1;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(21,3.8,320,12),new THREE.ShaderMaterial({
      uniforms, vertexShader:stripVertex, fragmentShader:stripFragment,
      side:THREE.DoubleSide, transparent:true, forceSinglePass:true,
    }));
    strip.frustumCulled=false;
    scene.add(studio,strip);
    queue(() => renderer.compile(scene,camera), () => renderer.initTexture(ink));
    function draw() {
      pending=0;
      if (dead) return;
      if (resized) {
        const width=canvas.clientWidth, height=canvas.clientHeight;
        if (!width || !height) return;
        const scale=Math.min(1.5,window.devicePixelRatio||1,Math.sqrt(1750000/(width*height)));
        const w=Math.round(width*scale), h=Math.round(height*scale);
        if (size.x!==w || size.y!==h) {
          renderer.setSize(w,h,false);
          size.set(w,h);
          camera.aspect=width/height;
          camera.updateProjectionMatrix();
        }
        portrait=width<=760 && camera.aspect<1.15;
        resized=false;
      }
      const [,lens,roll,bend,cx,cy] = pose(seconds);
      const z=lens*(portrait?1.65:1);
      const span=2*z*Math.tan(Math.PI/10);
      camera.position.set(portrait?0:(.5-cx)*span*camera.aspect,(portrait?-.14:.5-cy)*span,z);
      uniforms.time.value=seconds;
      uniforms.roll.value=roll;
      uniforms.bend.value=bend;
      uniforms.distanceZ.value=z;
      uniforms.travel.value=-2+advance(seconds,.05,.6)+advance(seconds,5/3,.35)+advance(seconds,10/3,.35)
        +advance(seconds,10,.53)+advance(seconds,20,.66);
      const ready = seconds>=5 && !!source!.dataset.live;
      uniforms.hasLive.value=ready ? 1 : 0;
      if (ready) {
        // The camera and the glass move on every tick. Only transfer newly
        // rendered pixels, bounded to one grade per two display frames.
        const stamp=source!.dataset.revision;
        const changed=stamp===undefined || stamp!==revision || uniforms.liveFrame.value!==live;
        if (changed && (seconds<lastCopy || seconds-lastCopy>=1/30)) {
          live.needsUpdate=true;
          uniforms.liveFrame.value=live;
          revision=stamp;
          lastCopy=seconds;
        }
      } else {
        uniforms.liveFrame.value=original;
        lastCopy=-Infinity;
      }
      renderer.render(scene,camera);
    }
    function refresh() {
      if (!pending&&!dead) pending=requestAnimationFrame(draw);
    }
    paint.current = next=>{
      seconds=next;
      requestProofs();
      if (seconds>-.65 || !preparing) refresh();
    };
    const observer = new ResizeObserver(()=>{
      resized=true;
      if (!preparing) refresh();
    });
    observer.observe(canvas);
    return () => {
      dead=true;
      paint.current=null;
      cancelAnimationFrame(pending);
      cancelAnimationFrame(preparing);
      jobs.length=0;
      releaseProofs();
      observer.disconnect();
      for (const mesh of [strip,studio]) { mesh.material.dispose(); mesh.geometry.dispose(); }
      for (const plate of plates) plate.dispose();
      for (const texture of [ink,live,original,aurora,blueHour]) texture.dispose();
      renderer.dispose();
    };
  },[]);
  useEffect(()=>{ paint.current?.(time); },[time]);
  return <canvas ref={surface} aria-hidden className="op-stock-ribbon"
    style={{position:"absolute",inset:0,width:"100%",height:"100%",pointerEvents:"none"}}/>;
}
