// Operator-only tool. Neither this server nor the dashboard enters the site bundle.
import { createServer } from "node:http";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const signature = Buffer.from("SHELF01");
const production = "https://silvergrain.fatehalam.com";
function keyBytes(key) {
  if(!/^[0-9a-f]{64}$/.test(key ?? ""))throw Error("Expected a private 32-byte key in lowercase hex.");
  return Buffer.from(key,"hex");
}

export function seal(snapshot,key) {
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",keyBytes(key),iv);
  cipher.setAAD(signature);
  const data=Buffer.concat([cipher.update(JSON.stringify(snapshot)),cipher.final()]);
  return Buffer.concat([signature,iv,cipher.getAuthTag(),data]);
}
export function unseal(file,key) {
  if(!file.subarray(0,7).equals(signature))throw Error("Unsupported backup.");
  const decipher=createDecipheriv("aes-256-gcm",keyBytes(key),file.subarray(7,19));
  decipher.setAAD(signature);
  decipher.setAuthTag(file.subarray(19,35));
  const snapshot=JSON.parse(Buffer.concat([decipher.update(file.subarray(35)),decipher.final()]).toString());
  if(snapshot.version!==1 || !Array.isArray(snapshot.items))throw Error("Unsupported snapshot.");
  return snapshot;
}

export function client(local,env=process.env,send=fetch){
  const key=local?env.SHELF_LOCAL_KEY:env.SHELF_OPERATOR_KEY;
  keyBytes(key);
  const service=local?"http://127.0.0.1:3457":production;
  return async function call(action,body,query={}){
    const params=new URLSearchParams({operator:action,...query});
    const response=await send(service+"/api/editions?"+params,{
      method:body?"POST":"GET", redirect:"error", cache:"no-store",
      signal:AbortSignal.timeout(15000),
      headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:body && JSON.stringify(body)
    });
    if(!response.headers.get("content-type")?.includes("application/json"))throw Error("Shelf did not respond with JSON.");
    const result=await response.json();
    if(!response.ok)throw Error(result.message||"Operator request failed.");
    return result;
  };
}

export async function snapshot(call,local){
  const items=[];
  let query={},revision;
  for(;;){
    const page=await call("backup",undefined,query);
    if(!Number.isSafeInteger(page.revision) || (revision!==undefined && page.revision!==revision))throw Error("Inconsistent backup. Retry.");
    revision=page.revision;
    items.push(...page.items);
    if(!page.before)break;
    query={before:String(page.before),revision:String(revision)};
  }
  return {version:1,source:local?"local":"production",created:new Date().toISOString(),revision,items};
}

export async function recover(call,data,apply){
  const result={missing:0,present:0,withdrawn:0,restored:0};
  const missing=[];
  for(const row of data.items){
    const {status}=await call("check",row);
    if(!["missing","present","withdrawn"].includes(status))throw Error("Unexpected recovery response.");
    if(status==="missing")missing.push(row);
    result[status]++;
  }
  // Validate every record before the first write. Each insert rechecks the
  // live shelf. An interrupted run is safe to repeat.
  if(apply)for(const row of missing){
    const {status}=await call("restore",row);
    if(!["restored","present","withdrawn"].includes(status))throw Error("Unexpected restore response.");
    result[status]++;
    result.missing--;
  }
  return result;
}

export async function dashboard(call,local){
  const page=await readFile(new URL("./shelf-dashboard.html",import.meta.url),"utf8");
  const path="/"+randomBytes(24).toString("hex");
  const server=createServer(async(req,res)=>{
    const host="127.0.0.1:"+server.address().port;
    const nonce=randomBytes(24).toString("hex");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Security-Policy",`default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Content-Type-Options","nosniff");
    if(req.headers.host!==host || req.url!==path)return res.writeHead(404).end();
    if(req.method==="GET"){
      res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});
      return res.end(page.replaceAll("__NONCE__",nonce).replace("__ORIGIN__",local?"http://127.0.0.1:3458":production));
    }
    if(req.method!=="POST" || req.headers.origin!=="http://"+host ||
      req.headers["content-type"]!=="application/json")return res.writeHead(403).end();
    res.setHeader("Content-Type","application/json");
    try{
      let text="";
      for await(const chunk of req){
        text+=chunk;
        if(text.length>512)return res.writeHead(413).end();
      }
      const {action,id,ticket,before}=JSON.parse(text);
      let response;
      if(action==="reports")response=await call("reports",undefined,before?{before:String(before)}:{});
      else if(action==="dismiss"||action==="remove")response=await call(action,{id,ticket});
      else return res.writeHead(400).end();
      res.end(JSON.stringify(response));
    }catch(error){
      res.writeHead(400).end(JSON.stringify({message:error.message}));
    }
  });
  server.listen(0,"127.0.0.1",()=>console.log("Private review session → http://127.0.0.1:"+server.address().port+path));
  return server;
}

async function main(){
  const args=process.argv.slice(2);
  const local=args[0]==="--local";
  if(local)args.shift();
  const [command,file,confirm]=args;
  if(!["review","backup","check","restore"].includes(command) || args.length!==(command==="review"?1:command==="restore"?3:2))
    throw Error("Use [--local] review | backup FILE | check FILE | restore FILE --recover-missing");
  const call=client(local);
  if(command==="review")return dashboard(call,local);
  const key=process.env.SHELF_BACKUP_KEY;
  keyBytes(key);
  if(key===process.env.SHELF_OPERATOR_KEY||key===process.env.SHELF_LOCAL_KEY)throw Error("Use a separate backup key.");
  if(command==="backup"){
    const data=await snapshot(call,local);
    const bytes=seal(data,key);
    await writeFile(file,bytes,{mode:0o600,flag:"wx"});
    const copy=unseal(await readFile(file),key);
    console.log("Verified encrypted backup",copy.created,copy.source,copy.items.length,"editions");
    return;
  }
  const data=unseal(await readFile(file),key);
  if(!local && data.source!=="production")throw Error("Local data cannot enter production.");
  if(command==="restore" && confirm!=="--recover-missing")throw Error("Read the recovery runbook first.");
  console.log(data.created,data.source,await recover(call,data,command==="restore"));
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  main().catch(error=>{console.error(error.message);process.exitCode=1;});
