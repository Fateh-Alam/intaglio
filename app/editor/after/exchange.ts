import { BRAND } from "../../lib/brand";
import { isDesktopApp,saveFile } from "../../lib/platform";
import { applyEdition, editionId, submission, type Edition, type Submission } from "../../lib/editions";
import { createIntaglioContainer } from "../../lib/intaglioContainer";
import { createIntaglioDocument, createRuntimeAssetStore } from "../../lib/intaglioDocument";
import { DEFAULT_SETTINGS, DEFAULT_WATERMARK, DEFAULT_ASSET_METADATA } from "../pageTypes";
import { DEFAULT_TEXT_OVERLAY } from "../../components/CinematicTextOverlay";
import { editionFilename } from "./edition";

export const localShelf = () => process.env.NEXT_PUBLIC_EDITIONS_LOCAL==="1" &&
  (isDesktopApp() || (typeof location!=="undefined" && ["localhost","127.0.0.1"].includes(location.hostname)));
function service() {
  if(localShelf())return "http://127.0.0.1:3457";
  return isDesktopApp()?BRAND.domain:location.origin;
}
export const publicLink=(id:string)=>(localShelf()&&isDesktopApp()?"http://127.0.0.1:3458":isDesktopApp()?BRAND.domain:location.origin)+"/recipes?id="+id;
export class ParentUnavailable extends Error {}
async function api<T>(params:string, init?:RequestInit):Promise<T>{
  const res=await fetch(service()+"/api/editions"+params,{cache:"no-store",credentials:"omit",redirect:"error",...init});
  if(!res.headers.get("content-type")?.includes("application/json")) throw Error("The community shelf is unavailable. You can still save a local recipe.");
  const result=await res.json();
  if(res.status===409)throw new ParentUnavailable("The original edition is unavailable on this shelf.");
  if(!res.ok)throw Error(result.message || "Couldn’t reach the shelf.");
  return result;
}
function verified(item:Edition):Edition {
  if(!editionId(item.id))throw Error("Unknown edition.");
  return {...submission(item),id:item.id,published:item.published};
}
export async function page(before:number|undefined,signal:AbortSignal){
  const result=await api<{items:Edition[];before:number|null}>(before?"?before="+before:"",{signal});
  return {...result,items:result.items.map(verified)};
}
export async function getEdition(id:string,signal:AbortSignal){
  return verified(await api<Edition>("?id="+encodeURIComponent(id),{signal}));
}
const ownership=(id:string)=>"silvergrain:edition-key:"+id;
export function ownerKey(id:string) {
  try{return localStorage.getItem(ownership(id))}catch{return null}
}
export async function publish(draft:Submission) {
  const {edition,key}=await api<{edition:Edition;key:string}>("",{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(submission(draft))
  });
  try{localStorage.setItem(ownership(edition.id),key)}catch{/* Always show a backup key too. */}
  return {edition:verified(edition),key};
}
export async function withdraw(id:string,key:string) {
  await api("?id="+id,{method:"DELETE",headers:{Authorization:"Bearer "+key}});
  try{localStorage.removeItem(ownership(id))}catch{}
}
export type ReportReason="other"|"spam"|"rights"|"abuse";
export const flagEdition=(id:string,reason:ReportReason="other")=>
  api("?id="+encodeURIComponent(id)+"&reason="+encodeURIComponent(reason),{method:"POST"});

export async function downloadEdition(input:Submission) {
  const document=await createIntaglioDocument({
    title: input.design.title, sourceFile:null,sourceName:"",imageInfo:null,
    settings:applyEdition(DEFAULT_SETTINGS,input.look),
    textOverlay:DEFAULT_TEXT_OVERLAY,watermark:DEFAULT_WATERMARK,
    metadata:{...DEFAULT_ASSET_METADATA,author:input.author},
    exportFormat:"image/jpeg",exportQuality:90,exportScale:1,exportRecipeId:null
  });
  document.publicEdition=true;
  document.recipeBox={design:input.design,parent:"id" in input && editionId(input.id)?input.id:input.parent};
  const blob=await createIntaglioContainer("recipe",document,createRuntimeAssetStore());
  return saveFile(blob,editionFilename(input.design.title)+".slvr");
}
