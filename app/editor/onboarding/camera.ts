import type { CSSProperties } from "react";

// Film time in seconds. A point on the 4:5 negative is held at an exact
// position on the screen, independent of the window or pixel density.
//                        seconds  width(vw)  focal x,y   screen x,y    roll, yaw, pitch
type Key = [number, number, number, number, number, number, number, number, number];
const path: Key[] = [
  // Match the wheel inside the opening diaphragm. Pull the lens away,
  // rack from the tread to the paint and then reveal the whole print.
  [0,153,61,66,70,51,0,0,0],
  [1,157,61,66,69,51,-3,0,0],
  [4.5,124,61,66,64,52,-2,0,0],
  [7.4,109,60,56,62,51,0,0,0],
  [9.3,109,57,49,58,49,0,0,0],
  [11.8,37,50,50,64,48,6,-19,5],
  [14.4,40,50,50,65,48,3,-12,4],
  // The loupe moves into the badge and the horizon pulls it level.
  [16.4,110,61,44,66,44,-2,0,0],
  [19.1,134,61,44,62,44,0,0,0],
  [21.5,34,50,50,64,50,-10,7,5],
  [24.6,35,50,50,61,49,0,0,0],
  [26.3,52,50,50,52,49,0,0,0],
  [29.6,104,61,66,66,51,0,0,0],
  // Expose, lift to the curve and settle back on the same bearing.
  [32,96,61,66,67,50,0,0,0],
  [34.4,98,61,66,66,50,0,0,0],
  [36.8,94,61,66,65,50,0,0,0],
  [39.3,91,61,66,65,50,0,0,0],
  [41.4,102,55,54,55,51,0,0,0],
  [44,97,55,54,56,50,0,0,0],
  [46.5,78,61,66,67,50,-2,-9,0],
  [49.5,72,61,66,67,47,-4,-14,2],
  [52.7,81,61,66,66,49,-2,-6,1],
  [55,107,61,66,62,48,0,0,0],
  [58.3,121,61,62,55,51,2,0,0],
  // Resolve the same frame into a relief of its light values.
  [60.1,65,57,54,63,50,-2,-5,1],
  [61.65,82,60,62,65,55,3,-4,2],
  [63.53,42,50,50,65,50,0,0,0],
  [64.9,36,50,50,64,49,-2,7,-2],
  // Pull off the surface into separated processing planes.
  [66.6,35,50,50,65,47,-8,29,-8],
  [69,33,50,50,65,46,-6,25,-9],
  [71.6,44,50,50,64,45,1,-20,2],
  [74,45,50,50,62,47,3,-15,0],
  [77.2,43,50,50,64,48,4,-5,-3],
  [80,77,50,52,55,52,1,0,0],
  // Local light moves left to right. Follow a seed up to the wall and
  // drop into the plane of the wheel as the depth map passes through it.
  [83,73,50,52,65,54,0,0,0],
  [86,108,50,44,50,53,0,0,0],
  [90,115,56,32,57,54,-1,0,0],
  [93.5,107,55,32,55,53,0,0,0],
  [95.6,53,50,47,65,47,-3,9,1],
  [97.5,43,50,47,66,47,-3,19,7],
  [99.1,53,53,51,65,50,0,3,0],
  [100.7,67,50,55,50,51,-1,3,0],
  [103.7,84,49,55,52,49,1,-2,0],
  [105,97,52,53,53,49,0,0,0],
  [109.8,108,52,50,51,51,0,0,0],
  [111,101,50,50,50,50,0,0,0],
  [114.8,154,61,44,64,47,-1,0,0],
  [117.4,177,61,44,64,47,0,0,0],
  [120,173,61,44,64,47,0,0,0],
  [123,156,61,44,64,47,0,0,0],
  [125,46,50,50,61,50,6,-18,4],
  // The film stock ribbon takes over while the plate keeps rendering.
  [148,46,50,50,61,50,6,-18,4],
  [150,115,59,54,57,46,0,0,0],
  [154.6,135,57,56,52,46,0,0,0],
  [157.5,73,47,52,52,49,4,13,-4],
  [159.5,69,48,52,55,48,0,6,-3],
  [161,121,54,46,54,52,0,0,0],
  [164.4,140,59,51,57,49,0,0,0],
  [167.4,60,52,51,59,48,-8,-21,6],
  [169.7,54,51,51,62,48,-5,-12,4],
  [171,119,57,52,54,48,1,0,0],
  [174.4,127,57,53,49,50,3,0,0],
  [177,113,53,48,52,49,0,0,0],
  [180,114,55,46,55,48,0,0,0],
  [184.5,123,57,48,56,47,0,0,0],
  [187.6,83,51,50,54,50,0,5,2],
  [189,75,50,52,54,51,0,4,0],
  // Follow the two baselines as the letters hit the plaster. Then slide
  // along the diagonal of the real print, landing on the die at 197.53.
  [190,74,52,50,53,50,-1,0,0],
  [191.25,91,72,23,68,46,4,-6,-2],
  [192.65,110,72,23,68,46,1,-4,0],
  [194.2,85,71,25,66,44,-3,-2,0],
  [195.4,64,60,64,66,50,-6,4,2],
  [196.7,87,80,79,65,49,-5,9,2],
  [197.53,102,83,85,68,51,-3,5,3],
  [197.67,100,83,85,68,52,-2,5,3],
  [198.85,85,83,85,68,48,1,2,1],
  [200,33,50,50,58,47,0,0,0],
  // Select exposures in a row, then wind the saved versions onto a stack.
  [202.4,24,50,50,50,41,-2,-4,4],
  [204.8,26,50,50,50,42,0,0,0],
  [206.4,54,60,61,66,48,4,-10,7],
  [207.65,88,61,66,67,51,-2,5,1],
  [208.65,86,61,66,67,51,-3,6,2],
  [209.9,39,50,50,65,46,-1,3,1],
  [211,49,50,47,66,51,-4,4,0],
  [212.9,51,51,44,65,44,3,-8,-2],
  [214.25,52,50,57,64,53,0,5,0],
  [215.9,45,50,50,64,51,2,-5,3],
  [217.4,49,50,47,62,49,-4,11,2],
  [219,44,50,50,60,51,0,-6,1],
  [221,28,50,50,52,40,-2,4,2],
  [222.4,28,50,50,50,39,0,1,1],
  [223.85,29,50,50,48,39,2,-5,0],
  [224.9,53,58,62,63,48,0,1,2],
  [226.5,91,61,66,66,51,0,0,0],
  [228.6,96,61,66,66,51,0,0,0],
  // One print, from the draft sleeve to the seal on the reverse.
  [230.5,59,50,52,65,46,-8,11,-6],
  [231.8,52,50,59,65,47,-4,8,-4],
  [234,31,50,50,65,47,-4,8,-4],
  // Enter on the ink, skim the edge as it catches the light, follow
  // the signature to the lower right, then reveal the whole print.
  [235.48,73,68,26,69,44,4,-9,2],
  [236.26,93,76,34,68,42,2,-8,3],
  [237.32,102,82,81,68,48,-4,7,2],
  [237.86,106,84,84,65,49,-3,5,1],
  [238.97,46,50,50,50,50,0,0,0],
  [239.75,46,50,50,50,50,0,0,0],
  [241,36,50,50,50,50,-4,0,0],
  [242.9,37,50,50,50,50,-2,0,0],
  [243.44,37,50,50,50,50,0,0,0],
  [244.96,36,50,50,28,50,0,0,0],
];
export const clamp=(t:number)=>Math.min(1,Math.max(0,t));
export const ramp=(x:number,a:number,b:number)=>{
  const t=clamp((x-a)/(b-a));
  return t*t*(3-2*t);
};

export function camera(time:number) {
  const n=path.findIndex(k=>k[0]>time);
  const i=n<0?path.length-2:Math.max(0,n-1);
  const k=path[i], l=path[i+1];
  const t=clamp((time-k[0])/(l[0]-k[0]));
  // Monotone cubic interpolation. The lens carries momentum through the
  // keyframes, coming to rest only on reversals. No overshoot across a crop.
  function tween(index:number) {
    function slope(j:number){
      if(j<=0||j>=path.length-1)return 0;
      const a=path[j-1],b=path[j],c=path[j+1];
      const v=(b[index]-a[index])/(b[0]-a[0]),w=(c[index]-b[index])/(c[0]-b[0]);
      return v*w<=0?0:2*v*w/(v+w);
    }
    const u=1-t;
    return k[index]*u*u*(1+2*t)+l[index]*t*t*(3-2*t)+(l[0]-k[0])*t*u*(slope(i)*u-slope(i+1)*t);
  }
  const [width,x,y,cx,cy,z,yaw,pitch]=[1,2,3,4,5,6,7,8].map(tween);
  const final=ramp(time,243.44,244.96);
  const flip=180*(ramp(time,240,241.04)+ramp(time,243.02,243.86))-(time>=240.52?180:0)-(time>=243.44?180:0);
  // Match the resting print in the grid before giving layout back to CSS.
  const narrow=innerWidth<=760;
  const head=narrow?64:Math.min(120,Math.max(72,.11*innerHeight));
  const foot=narrow?70:Math.min(108,Math.max(74,.10*innerHeight));
  const stage=Math.max(580,innerHeight)-head-foot;
  const printHeight=Math.min(stage*(narrow?.385:.84),innerWidth*(narrow?.72:.42));
  // The desk is taller than it is wide in a portrait window. Shoot the
  // instrument above its legend, reserving the lower third for the type.
  const aspect=innerWidth/innerHeight;
  const stacked=narrow && aspect<1.15;
  const close=ramp(width,54,100);
  const fit=stacked?Math.min(2.05,1/aspect):Math.min(1,1.57/aspect);
  const size=width*(fit+(1-fit)*close*.85);
  const w=size*(1-final)+final*80*printHeight/innerWidth;
  const landingX=stacked?50+(cx-63)*.24*(1-final):cx+final*(narrow?22:0);
  const landingY=stacked?(36+(cy-49)*.55+14*ramp(time,237.25,238.9))*(1-final)+final*100*(head+stage*.224)/innerHeight
    :cy+final*(100*(head+stage*(narrow?.224:.48))/innerHeight-50);
  return {
    transformOrigin:x+"% "+y+"%",
    transform:"translate3d("+landingX+"vw,"+landingY+"dvh,0) translate("+(-x)+"%,"+(-y)+"%) perspective(190vw) rotateZ("+z+"deg) rotateY("+(yaw+flip)+"deg) rotateX("+pitch+"deg) scale("+w/64+")",
    "--turn":(180*ramp(time,214.4,215.6)-(time>=215?180:0))+"deg",
    "--gate":1-ramp(width,58,95),
    "--shine":(50+yaw*3)+"%",
  } as CSSProperties;
}
