import { submission, editionId, type Edition } from "../app/lib/editions";
type Field = string | number | null;
type SQL = {exec(sql: string, ...params: Field[]):Iterable<Record<string, Field>>};
const apiPath = "/api/editions";
const headers = { "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" };
const json = (body: unknown, status = 200) => Response.json(body, {status, headers});
const fail = (message:string,status=400) => json({message},status);
const secretHash = async (value:string) => {
  const bytes = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,"0")).join("");
};
const token = () => crypto.randomUUID().replaceAll("-","");

export function initialize(db:SQL) {
  db.exec("CREATE TABLE IF NOT EXISTS editions (seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE, body TEXT NOT NULL, owner TEXT NOT NULL, reported INTEGER DEFAULT 0)");
  db.exec("CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, expires INTEGER NOT NULL, uses INTEGER NOT NULL)");
}
const get=(db:SQL,sql:string,...args:Field[])=>Array.from(db.exec(sql,...args))[0];

async function readJson(request:Request) {
  if (!request.body || !request.headers.get("content-type")?.startsWith("application/json")) throw Error();
  const reader=request.body.getReader();
  const bytes=new Uint8Array(32768);
  let offset=0;
  for (;;) {
    const part=await reader.read();
    if (part.done) break;
    if (offset+part.value.length>bytes.length) {await reader.cancel();throw Error()}
    bytes.set(part.value,offset);
    offset+=part.value.length;
  }
  return JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset)));
}

export async function operate(db:SQL, request: Request, now=Date.now()) {
  const url=new URL(request.url);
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
    const row=get(db,"DELETE FROM editions WHERE id=? AND owner=? RETURNING id",id,await secretHash(key));
    return row?json({removed:true}):fail("Check your removal key or refresh the shelf.",403);
  }
  if(request.method!=="POST")return fail("Method unavailable.",405);
  // The address is a transient quota input. No address appears in an edition.
  const bucket=Math.floor(now/3600000);
  const hash=await secretHash(bucket+"-"+(request.headers.get("CF-Connecting-IP")??"local"));
  db.exec("DELETE FROM limits WHERE expires<=?",now);
  const limit=get(db,"INSERT INTO limits VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET uses=uses+1 RETURNING uses",hash,(bucket+1)*3600000);
  if(Number(limit.uses)>20)return fail("Please try again next hour.",429);
  if(id) {
    const flagged=get(db,"UPDATE editions SET reported=1 WHERE id=? RETURNING id",id);
    return flagged?json({reported:true}):fail("Edition missing.",404);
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
  return json({edition,key},201);
}

export async function routeEditions(request:Request, handle:(request:Request)=>Promise<Response>) {
  const origin=request.headers.get("Origin");
  const url=new URL(request.url);
  if(url.pathname!==apiPath)return fail("Not found.",404);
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
