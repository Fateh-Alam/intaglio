import {drawRelief, w, h} from "./relief";

let sample:Uint8ClampedArray;
const heights=new Float32Array(w*h);
type Request={pixels:Uint8ClampedArray}|{position:number;frame:ImageData};

self.onmessage=({data}:MessageEvent<Request>)=>{
  if("pixels" in data){
    sample=data.pixels;
    return;
  }
  const {position,frame}=data;
  drawRelief(frame,sample,heights,position);
  self.postMessage({frame,position},{transfer:[frame.data.buffer]});
};
