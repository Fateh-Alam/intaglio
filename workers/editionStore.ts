import { submission, editionId, type Edition } from "../app/lib/editions";
import { authorized, changed, fail, get, initializeOperations, json, operator, readJson, removed, validReason, type SQL } from "./shelfOperations";
const apiPath = "/api/editions";
const secretHash = async (value:string) => {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
};
const token = () => crypto.randomUUID().replaceAll("-","");

export function initialize(db:SQL) {
  db.exec("CREATE TABLE IF NOT EXISTS editions (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL, owner TEXT NOT NULL, reported INTEGER DEFAULT 0)");
  db.exec("CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, uses INTEGER NOT NULL)");
  initializeOperations(db);
}

async function quota(db:SQL,request:Request,now:number,scope:string){
  const bucket=Math.floor(now/3600000);
  const hash=await secretHash(scope+"-"+bucket+"-"+(request.headers.get("CF-Connecting-IP")??"local"));
  db.exec("DELETE FROM limits WHERE expires<=?",now);
  const limit=get(db,"INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET uses=uses+1 RETURNING uses",hash,(bucket+1)*3600000);
  return Number(limit.uses);
}
export async function operate(db:SQL, request: Request, now=Date.now(),secret?:string) {
  const url=new URL(request.url);
  if(url.searchParams.has("operator"))return operator(db,request,secret);
  const id=url.searchParams.get("id");
  if(id!==null && !editionId(id))return fail("Invalid edition.");
  if(request.method==="GET") {
    if(id) {
      const row=get(db,"SELECT body FROM editions WHERE id=?",id);
      return row?json(JSON.parse(String(row.body))):fail("This edition has been withdrawn or could not be found.",404);
    }
    const before=Number(url.searchParams.get("before")??Number.MAX_SAFE_INTEGER);
    if(!Number.isSafeInteger(before)||before<=0)return fail("Invalid page.");
    const rows=Array.from(db.exec("SELECT body, seq FROM editions WHERE seq < ? ORDER BY seq DESC LIMIT 7",before));
    return json({items:rows.slice(0,6).map(row=>JSON.parse(String(row.body))),before:rows.length>6?rows[5].seq:null});
  }
  if (request.method==="DELETE") {
    const key=request.headers.get("Authorization")?.replace(/^Bearer /,"");
    if(!id || !editionId(key))return fail("The removal key is missing.",403);
    if(await quota(db,request,now,"withdraw")>60)return fail("Please try again next hour.",429);
    const row=get(db,"DELETE FROM editions WHERE id=? AND owner=? RETURNING id",id,await secretHash(key));
    if(row)removed(db,id);
    return row?json({removed:true}):fail("Check your removal key or refresh the shelf.",403);
  }
  if(request.method!=="POST")return fail("Method unavailable.",405);
  // The address is a transient quota input. No address appears in an edition.
  if(await quota(db,request,now,"write")>20)return fail("Please try again next hour.",429);
  if(id) {
    const reason=url.searchParams.get("reason")??"other";
    if(!validReason(reason))return fail("Unknown report reason.");
    if(!get(db,"SELECT id FROM editions WHERE id=?",id))return fail("Edition missing.",404);
    if(await quota(db,request,now,"flag-"+id)>1)return json({reported:true});
    const flagged=get(db,"UPDATE editions SET reported=1 WHERE id=? AND reported=0 RETURNING id",id);
    if(flagged){
      db.exec("INSERT INTO flags VALUES(?,?,?,?)",id,reason,now,crypto.randomUUID());
      changed(db);
    }
    return json({reported:true});
  }
  let draft;
  try {
    const data=await readJson(request);
    draft=submission(data);
    // Reject over-sharing rather than silently storing arbitrary nested properties.
    if (JSON.stringify(draft)!==JSON.stringify(data)) return fail("Only a public recipe and box design are accepted.");
  } catch { return fail("Check the title, artist and look. Editions are limited to 32 KB."); }
  const key=token();
  const owner=await secretHash(key);
  if(draft.parent && !get(db,"SELECT id FROM editions WHERE id=?",draft.parent))
    return fail("The parent edition has been withdrawn.",409);
  const edition:Edition={...draft,id:token(),published:now};
  db.exec("INSERT INTO editions(id,body,owner) VALUES(?,?,?)",edition.id,JSON.stringify(edition),owner);
  changed(db);
  return json({edition,key},201);
}

export async function routeEditions(request:Request, handle:(request:Request)=>Promise<Response>,secret?:string) {
  const origin=request.headers.get("Origin");
  const url=new URL(request.url);
  if(url.pathname!==apiPath)return fail("Not found.",404);
  if(url.searchParams.has("operator"))return authorized(request,secret)?handle(request):fail("Unavailable.",403);
  const local=["localhost","127.0.0.1"].includes(url.hostname);
  const allowed=!origin || origin===url.origin || origin==="tauri://localhost" ||
    (local && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
  if(!allowed)return fail("This origin cannot access editions.",403);
  const response=request.method==="OPTIONS"?new Response(null,{status:204}):await handle(request);
  const result=new Response(response.body,response);
  if(origin)result.headers.set("Access-Control-Allow-Origin",origin);
  result.headers.set("Vary","Origin");
  result.headers.set("Access-Control-Allow-Methods","GET, POST, DELETE, OPTIONS");
  result.headers.set("Access-Control-Allow-Headers","Content-Type, Authorization");
  return result;
}
