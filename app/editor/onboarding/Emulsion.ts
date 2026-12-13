import * as THREE from "three";

// Preserve the previous grade on the GPU. A canvas readback in a layout
// effect used to make the first frame of a new shot wait for the last one.
const direct = new Set(["local","watermark","draft","export","batch","object","depth","engine",
  "portable","archive","tone","grain","stock","math","layout","film","recipe","grunge"]);
const radial = new Set(["optics","halo","mixer","develop"]);
const curtain = new Set(["silver","amber","monochrome","exposure"]);

export interface ExposureTransition {
  id: string;
  progress: number;
}

export function transition(id:string, t:number):ExposureTransition {
  const f = direct.has(id) ? 1 : Math.min(1, Math.max(0,t/.24));
  return {id,progress:f*f*(3-2*f)};
}

export class Emulsion {
  private previous?: THREE.FramebufferTexture;
  private active = false;
  private id?: string;
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly camera = new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  private readonly ink = new THREE.ShaderMaterial({
    uniforms:{print:{value:null}, amount:{value:0}, mode:{value:0}},
    depthWrite:false,depthTest:false,transparent:true,
    vertexShader:`varying vec2 point;
      void main(){point=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D print;
      uniform float amount,mode;
      varying vec2 point;
      void main(){
        float reveal=1.-amount;
        if(mode>1.5){
          float edge=distance(point,vec2(.61,.40));
          reveal=smoothstep(1.12*amount-.20,1.12*amount,edge);
        }else if(mode>.5){
          float edge=.76*point.x+.24*point.y;
          reveal=smoothstep(1.20*amount-.20,1.20*amount,edge);
        }
        gl_FragColor=vec4(texture2D(print,point).rgb,reveal);
      }`,
  });
  private readonly quad = new THREE.Mesh(this.geometry,this.ink);

  prime(renderer:THREE.WebGLRenderer){
    const curtain={id:"silver",progress:0};
    this.before(renderer,{id:"first",progress:1});
    this.before(renderer,curtain);
    this.after(renderer,curtain);
    this.before(renderer);
  }

  before(renderer:THREE.WebGLRenderer, shot?:ExposureTransition){
    if(shot?.id===this.id)return;
    this.active=false;
    const from=this.id;
    this.id=shot?.id;
    if(!from||!shot||shot.progress>=1)return;
    const {width,height}=renderer.domElement;
    if(this.previous?.image.width!==width||this.previous.image.height!==height){
      this.previous?.dispose();
      this.previous=new THREE.FramebufferTexture(width,height);
      this.ink.uniforms.print.value=this.previous;
    }
    renderer.setRenderTarget(null);
    renderer.copyFramebufferToTexture(this.previous);
    this.ink.uniforms.mode.value=radial.has(shot.id)?2:curtain.has(shot.id)||shot.id.startsWith("fx:")?1:0;
    this.active=true;
  }

  after(renderer:THREE.WebGLRenderer, shot?:ExposureTransition){
    if(!this.active||!shot||shot.progress>=1)return;
    this.ink.uniforms.amount.value=shot.progress;
    const auto=renderer.autoClear;
    renderer.autoClear=false;
    try{renderer.render(this.quad,this.camera);}
    finally{renderer.autoClear=auto;}
  }

  dispose(){
    this.previous?.dispose();
    this.geometry.dispose();
    this.ink.dispose();
  }
}
