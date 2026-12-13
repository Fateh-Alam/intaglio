import { ramp } from "./camera";

// A relief of the actual Firebird pixels. Keep the drawing orthographic,
// including its plinth, so projection seams meet exactly at every tilt.
export const w = 96, h = 120, width = 640, height = 800;
const rgb = (r:number,g:number,b:number) =>
  0xff000000 | (Math.min(255,b)<<16) | (Math.min(255,g)<<8) | Math.min(255,r);

export function drawRelief(frame:ImageData, pixels:Uint8ClampedArray, heights:Float32Array, t:number){
  const lift = ramp(t,.035,.39)*(1-ramp(t,.79,.99));
  const theta=lift*(.18+.17*t), tilt=lift*.46;
  const side=(1-.055*lift)*Math.min(width/(Math.cos(theta)*w+Math.sin(theta)*h),
    height/(Math.cos(theta)*h+Math.sin(theta)*w));
  const ux=Math.cos(theta)*side,uy=Math.sin(theta)*side;
  const vx=-uy*Math.cos(tilt),vy=ux*Math.cos(tilt);
  const output=new Uint32Array(frame.data.buffer);
  output.fill(0);
  const slopeX=vx/ux,slopeY=vy/Math.max(uy,1e-6);
  // Pins rise in rows as the soft reflection travels across the plate.
  const scan=(w*.47+h+8)*ramp(t,.28,.81)-4;
  for(let k=0;k<w*h;k++){
    const p=k*4;
    const luminance=(.2126*pixels[p]+.7152*pixels[p+1]+.0722*pixels[p+2])/255;
    const delay=(Math.floor(k/w)+.47*(k%w))/(h+.47*w)*.23;
    heights[k]=lift*(29+55*luminance*ramp(t,.085+delay,.305+delay));
  }
  // A pin touches its two nearest neighbours. Only rasterise the exposed
  // part of each face rather than redrawing through all the hidden columns.
  for(let y=0;y<h;y++){
    for(let x=w-1;x>=0;x--){
      const k=y*w+x, p=k*4;
      const r=pixels[p],green=pixels[p+1],b=pixels[p+2];
      const rise=heights[k];
      const left=width/2+(x-w/2)*ux+(y-h/2)*uy;
      const top=height/2+(x-w/2)*vx+(y-h/2)*vy+lift*48-rise;
      const glow=Math.max(0,1-Math.abs(y+x*.47-scan)/3.8);
      const shine=lift*(glow*glow*79+6);
      const cap=rgb(r+shine,green+shine*.75,b+shine*.46);
      const bevel=rgb(r+shine+39*lift,green+shine*.75+32*lift,b+shine*.46+22*lift);
      const faceA=rgb(r*.72+16,green*.60+7,b*.44+2);
      const faceB=rgb(r*.33+5,green*.39+8,b*.48+17);
      const rim=rgb(r*.14+8,green*.13+7,b*.12+7);
      for(let i=Math.ceil(left);i<left+ux+uy;i++){
        if(i<0||i>=width)continue;
        const d=i-left;
        const warm=d<uy;
        const near=top+(warm?d*slopeY:vy+(d-uy)*slopeX);
        const far=top+(d<ux?d*slopeX:vx+(d-ux)*slopeY);
        const outside=warm?x===0:y===h-1;
        const next=outside?0:heights[warm?k-1:k+w];
        const bottom=near+rise;
        let j=Math.max(0,Math.floor(far));
        for(;j<near&&j<height;j++) output[width*j+i]=j-far<.52*lift?bevel:cap;
        const wall=warm?faceA:faceB;
        for(;j<bottom-next&&j<height;j++) {
          // A sliver of copper registers the foot of each sample. The
          // plinth beneath runs back to the ridged grip of the opening.
          const z=bottom-j;
          const fill=z>26*lift?wall:
            z>23*lift?rim:
            z>20*lift?(warm?0xff64aeff:0xff2045cc):
            z>8*lift?((i%4===1)?0xff201a17:warm?0xff3e3735:0xff302a29):
            z>5*lift?(warm?0xff594d46:0xff40372f):0xff181617;
          output[width*j+i]=fill;
        }
      }
    }
  }
}
