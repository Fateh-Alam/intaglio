import {saveFile} from "../../lib/platform";

export function celebrate(blob: Blob, name:string) {
  window.dispatchEvent(new CustomEvent("silvergrain:print", {detail:{blob,name}}));
}

export async function saveArtwork(canvas: HTMLCanvasElement, name:string) {
  const blob = await new Promise<Blob>((resolve,reject)=>
    canvas.toBlob(value=> value ? resolve(value) : reject(Error("Could not prepare artwork.")), "image/png"));
  const filename=name+".png";
  const saved=await saveFile(blob,filename);
  if(saved)celebrate(blob,filename);
  return saved;
}
