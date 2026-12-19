import { editionId, submission, type Edition } from "../app/lib/editions";

type Field = string | number | null;
export type SQL = {exec(sql: string, ...params: Field[]):Iterable<Record<string, Field>>};
export const get=(db:SQL,sql:string,...args:Field[])=>Array.from(db.exec(sql,...args))[0];
const headers = { "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff" };
export const json = (body: unknown, status = 200) => Response.json(body, {status, headers});
export const fail = (message:string,status=400) => json({message},status);
const reasons = ["other","spam","rights","abuse"];
export const validReason=(reason:string)=>reasons.includes(reason);

export function initializeOperations(db:SQL){
  db.exec("CREATE INDEX IF NOT EXISTS edition_queue ON editions(reported, seq)");
  db.exec("CREATE INDEX IF NOT EXISTS quota_expiry ON limits(expires)");
  db.exec("CREATE TABLE IF NOT EXISTS flags (id TEXT PRIMARY KEY, reason TEXT NOT NULL, received INTEGER NOT NULL, ticket TEXT NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS withdrawn (id TEXT PRIMARY KEY)");
  db.exec("CREATE TABLE IF NOT EXISTS shelf_meta (id INTEGER PRIMARY KEY, revision INTEGER NOT NULL)");
  db.exec("INSERT OR IGNORE INTO shelf_meta VALUES(1,0)");
}
export function changed(db:SQL){
  db.exec("UPDATE shelf_meta SET revision=revision+1 WHERE id=1");
}
export function removed(db:SQL,id:string){
  // Keep only the random ID. An older backup must never republish a withdrawal.
  db.exec("INSERT OR IGNORE INTO withdrawn VALUES(?)",id);
  db.exec("DELETE FROM flags WHERE id=?",id);
  changed(db);
}
export async function readJson(request:Request,limit=32768) {
  if (!request.body || request.headers.get("content-type")?.split(";")[0].trim()!=="application/json") throw Error();
  const reader=request.body.getReader();
  const bytes=new Uint8Array(limit);
  let offset=0;
  for (;;) {
    const part=await reader.read();
    if (part.done) break;
    if (offset+part.value.length>bytes.length) {await reader.cancel();throw Error()}
    bytes.set(part.value,offset);
    offset+=part.value.length;
  }
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(0,offset)));
}

const hex=/^[0-9a-f]{64}$/;
// The Worker secret is server-only, separate from every publisher's removal key.
export function authorized(request:Request,secret?:string){
  if(!secret || !hex.test(secret) || request.headers.has("origin") || request.headers.has("sec-fetch-site"))return false;
  const token=request.headers.get("Authorization");
  if(!token || !/^Bearer [0-9a-f]{64}$/.test(token))return false;
  let different=0;
  for(let i=0;i<64;i++)different|=secret.charCodeAt(i)^token.charCodeAt(i+7);
  return different===0;
}

type RecordRow={seq:number;body:string;owner:string;reported:0|1;reason:string|null;received:number|null};
function restoreRecord(db:SQL,row:RecordRow,apply:boolean){
  const {seq,body,owner,reported,reason,received}=row;
  const parsed=JSON.parse(body) as Edition;
  const {id,published}=parsed;
  if(!editionId(id) || typeof owner!=="string" || !hex.test(owner) ||
     !Number.isSafeInteger(seq) || seq<1 || !Number.isSafeInteger(published) || published<1 ||
     (reported!==0 && reported!==1) || (reason!==null && (!reported||!validReason(reason))) ||
     (received!==null && (!reported||!Number.isSafeInteger(received)||received<1)) ||
     JSON.stringify({...submission(parsed),id,published})!==body ||
     new TextEncoder().encode(JSON.stringify(submission(parsed))).length>32768)throw Error();
  if(get(db,"SELECT id FROM withdrawn WHERE id=?",id))return json({status:"withdrawn"});
  const match=get(db,"SELECT id,body,owner,seq FROM editions WHERE id=? OR seq=?",id,seq);
  if(match){
    if(match.id!==id || match.seq!==seq || match.owner!==owner || match.body!==body)
      return fail("Conflicting edition. No records overwritten.",409);
    return json({status:"present"});
  }
  if(!apply)return json({status:"missing"});
  db.exec("INSERT INTO editions(seq,id,body,owner,reported) VALUES(?,?,?,?,?)",seq,id,body,owner,reported);
  if(reported)db.exec("INSERT INTO flags VALUES(?,?,?,?)",id,reason??"other",received??published,crypto.randomUUID());
  changed(db);
  return json({status:"restored"});
}

export async function operator(db:SQL,request:Request,secret?:string){
  if(!authorized(request,secret))return fail("Unavailable.",403);
  const params=new URL(request.url).searchParams;
  const action=params.get("operator");
  if(request.method==="GET" && (action==="reports" || action==="backup")){
    const before=Number(params.get("before")??Number.MAX_SAFE_INTEGER);
    if(!Number.isSafeInteger(before)||before<1)return fail("Invalid page.");
    const revision=get(db,"SELECT revision FROM shelf_meta WHERE id=1").revision;
    if(action==="backup" && params.has("revision") && String(revision)!==params.get("revision"))
      return fail("Shelf changed during backup. Retry.",409);
    const queue=action==="reports";
    const rows=Array.from(db.exec(`SELECT e.seq,e.body,e.reported,f.reason,f.received,${queue?"f.ticket":"e.owner"}
      FROM editions e LEFT JOIN flags f ON e.id=f.id WHERE e.seq<? ${queue?"AND e.reported=1":""}
      ORDER BY e.seq DESC LIMIT 9`,before));
    const items=rows.slice(0,8);
    const next=rows.length>8?items[7].seq:null;
    if(!queue)return json({items,before:next,revision});
    const total=get(db,"SELECT count(*) AS n FROM editions WHERE reported=1").n;
    return json({total,before:next,items:items.map(r=>({
      edition:JSON.parse(String(r.body)),reason:r.reason??"other",received:r.received,ticket:r.ticket??"legacy"
    }))});
  }
  if(request.method==="POST"){
    if(action==="check" || action==="restore"){
      let row;
      try{row=await readJson(request,73728)}catch{return fail("Invalid recovery data.")}
      try{return restoreRecord(db,row,action==="restore")}catch{return fail("Cannot recover this record. Check the backup and schema.")}
    }
    if(action==="remove" || action==="dismiss"){
      let body;
      try{body=await readJson(request,256)}catch{return fail("Invalid review.")}
      if(!editionId(body?.id))return fail("Invalid edition.");
      const current=get(db,"SELECT f.ticket FROM editions e LEFT JOIN flags f ON e.id=f.id WHERE e.id=? AND e.reported=1",body.id);
      if(!current || (current.ticket??"legacy")!==body.ticket)return fail("This report has changed. Refresh the queue.",409);
      if(action==="remove"){
        db.exec("DELETE FROM editions WHERE id=?",body.id);
        removed(db,body.id);
      }else{
        db.exec("UPDATE editions SET reported=0 WHERE id=?",body.id);
        db.exec("DELETE FROM flags WHERE id=?",body.id);
        changed(db);
      }
      return json({ok:true});
    }
  }
  return fail("Unknown operation.",405);
}
