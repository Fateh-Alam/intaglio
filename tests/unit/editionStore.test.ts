import {createRequire} from "node:module";
import {expect,test} from "vitest";
import {initialize, operate, routeEditions} from "../../workers/editionStore";
import {submission} from "../../app/lib/editions";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";

// Node 24 provides sqlite. The app still compiles against Node 20 declarations.
const {DatabaseSync}=createRequire(import.meta.url)("node:sqlite") as {
  DatabaseSync: new (file:string)=>{close():void; prepare(query:string):{
    get(...args:unknown[]):Record<string,unknown>|undefined;
    all(...args:unknown[]):Record<string,unknown>[];
  }};
};
function fixture(){
  const sql=new DatabaseSync(":memory:");
  const db={exec(query:string,...params:(number|string|null)[]){
    return sql.prepare(query).all(...params) as Record<string,number|string|null>[];
  }};
  initialize(db);
  const draft=submission({author:"Studio",design:{title:"Milk teeth",variant:2,paper:1},parent:null,look:DEFAULT_SETTINGS});
  let now=100;
  const api=(path="",method="GET",body?:unknown,key?:string, origin="https://example.org")=>{
    const req=new Request("https://example.org/api/editions"+path,{method, headers:{
      origin,"content-type":"application/json",...(key?{authorization:"Bearer "+key}:{})
    },body:body===undefined?undefined:JSON.stringify(body)});
    return routeEditions(req,r=>operate(db,r,now));
  };
  const request=(req:Request,secret?:string)=>routeEditions(req,r=>operate(db,r,now,secret),secret);
  return {sql,api,draft,request,next:()=>{now+=3600000}};
}

test("an edition, its remix and withdrawal work across visits without leaking the deletion credential",async()=>{
  const {sql,api,draft}=fixture();
  const res=await api("","POST",draft);
  expect(res.status).toBe(201);
  const {key,edition}=await res.json();
  const item="?id="+edition.id;
  const listed=await api();
  expect(listed.headers.get("cache-control")).toBe("no-store");
  expect(await listed.json()).toEqual({items:[edition],before:null});
  expect(JSON.stringify(sql.prepare("select * from editions").all())).not.toContain(key);
  expect(await (await api(item)).json()).toEqual(edition);
  const remix={...draft,parent:edition.id};
  const child=await (await api("","POST",remix)).json();
  expect(child.edition.parent).toEqual(edition.id);
  expect((await api(item,"DELETE",undefined,child.key)).status).toBe(403);
  expect((await api(item,"POST")).status).toBe(200);
  expect(sql.prepare("SELECT reported FROM editions WHERE id=?").get(edition.id)?.reported).toBe(1);
  expect((await api(item,"DELETE",undefined,key)).status).toBe(200);
  expect((await api(item)).status).toBe(404);
  expect((await api("","POST",remix)).status).toBe(409);
  expect((await api("?id="+child.edition.id)).status).toBe(200);
  sql.close();
});
test("invalid identifiers, unexpected files, oversize data and third party writes are refused",async()=>{
  const {api,draft,sql}=fixture();
  expect((await api("?id=invalid")).status).toBe(400);
  for(const data of [{...draft,photo:"private"},{...draft,look:{...draft.look,metadata:"private"}},
    {...draft,author:"extra".repeat(18000)},{...draft,design:{...draft.design,paper:22}}]){
    expect((await api("","POST",data)).status).toBe(400);
  }
  expect((await api("","POST",draft,undefined,"https://example.org.evil.test")).status).toBe(403);
  expect((await api("","OPTIONS",undefined,undefined,"tauri://localhost")).headers.get("Access-Control-Allow-Origin")).toBe("tauri://localhost");
  expect((await (await api()).json()).items).toEqual([]);
  sql.close();
});
test("cursor pages stay stable across publications and quotas expire",async()=>{
  const {api,draft,next,sql}=fixture();
  for(let i=0;i<7;i++)expect((await api("","POST",draft)).status).toBe(201);
  const top=await (await api()).json();
  expect(top.items).toHaveLength(6);
  for(let i=0;i<13;i++)expect((await api("","POST",draft)).status).toBe(201);
  const second=await (await api("?before="+top.before)).json();
  expect(second.items).toHaveLength(1);
  expect(second.before).toBeNull();
  expect((await api("","POST",draft)).status).toBe(429);
  next();
  expect((await api("","POST",draft)).status).toBe(201);
  sql.close();
});

// Exercise the real operator CLI against two isolated in-memory Workers. No
// credentials, network, test publication or host filesystem are required.
const secret="ab".repeat(32);
const archiveKey="cd".repeat(32);
const path="https://example.org/api/editions";
type Call=(action:string,body?:unknown,query?:Record<string,string>)=>Promise<{
  items:Array<{ticket:string;reason:string;edition:{id:string}}>;total:number;status:string;revision:number;before:number|null;
}>;
type Snapshot={items:unknown[];revision:number};
const cli=createRequire(import.meta.url)("../../scripts/shelf-operator.mjs") as {
  client:(local:boolean,env:Record<string,string>,send:(url:string,init:RequestInit)=>Promise<Response>)=>Call;
  snapshot:(call:Call,local:boolean)=>Promise<Snapshot>;
  recover:(call:Call,data:Snapshot,apply:boolean)=>Promise<Record<string,number>>;
  seal:(data:Snapshot,key:string)=>Buffer;
  unseal:(bytes:Buffer,key:string)=>Snapshot;
};

function operator(test:ReturnType<typeof fixture>){
  return cli.client(true,{SHELF_LOCAL_KEY:secret},(url,init)=>{
    expect(new URL(url).origin).toBe("http://127.0.0.1:3457");
    expect(init.redirect).toBe("error");
    return test.request(new Request(url,init),secret);
  });
}

test("operator interface is closed without the separate secret and refuses browser requests",async()=>{
  const {request,sql}=fixture();
  const url=path+"?operator=backup";
  const auth={Authorization:"Bearer "+secret};
  const cases:[HeadersInit,string?][]=[
    [{},secret],[auth],[auth,"abc"],[{Authorization:"Bearer "+archiveKey},secret],
    [{Authorization:"Bearer "+secret.slice(0,32)},secret],
    [{...auth,Origin:"https://example.org"},secret],[{...auth,Origin:"tauri://localhost"},secret],
    [{...auth,"Sec-Fetch-Site":"same-origin"},secret]
  ];
  for(const [headers,key] of cases){
    const response=await request(new Request(url,{headers}),key);
    expect(response.status).toBe(403);
    expect(response.headers.has("Access-Control-Allow-Origin")).toBe(false);
  }
  let forwarded=false;
  await routeEditions(new Request(url),async()=>{forwarded=true;return new Response()},secret);
  expect(forwarded).toBe(false);
  expect(()=>cli.client(true,{SHELF_OPERATOR_KEY:secret},async()=>new Response())).toThrow();
  sql.close();
});

test("review is private, deduplicated and protected against stale removal clicks",async()=>{
  const f=fixture(),call=operator(f);
  const {edition}=await (await f.api("","POST",f.draft)).json();
  const item="?id="+edition.id;
  expect((await f.api(item+"&reason=private-message","POST")).status).toBe(400);
  expect((await f.api(item+"&reason=rights","POST")).status).toBe(200);
  const first=await call("reports");
  expect(first.total).toBe(1);
  expect(first.items[0].reason).toBe("rights");
  expect(JSON.stringify(first)).not.toContain('"owner"');
  expect(await (await f.api(item)).json()).toEqual(edition);
  await f.api(item+"&reason=spam","POST");
  expect(await call("reports")).toEqual(first);
  const old={id:edition.id,ticket:first.items[0].ticket};
  await call("dismiss",old);
  expect((await call("reports")).total).toBe(0);
  await f.api(item,"POST");
  expect((await call("reports")).total).toBe(0);
  f.next();
  await f.api(item,"POST");
  await expect(call("remove",old)).rejects.toThrow(/changed/);
  const current=await call("reports");
  expect(current.items[0].reason).toBe("other");
  await call("remove",{...old,ticket:current.items[0].ticket});
  expect((await f.api(item)).status).toBe(404);
  expect((await call("reports")).total).toBe(0);
  f.sql.close();
});

test("rc.14 reports remain actionable and private removal attempts are bounded independently",async()=>{
  const f=fixture(),call=operator(f);
  const {edition,key}=await (await f.api("","POST",f.draft)).json();
  f.sql.prepare("UPDATE editions SET reported=1").all();
  const current=await call("reports");
  expect(current.items[0].ticket).toBe("legacy");
  await call("dismiss",{id:edition.id,ticket:"legacy"});
  const item="?id="+edition.id;
  for(let i=0;i<60;i++)expect((await f.api(item,"DELETE",undefined,"a".repeat(32))).status).toBe(403);
  expect((await f.api(item,"DELETE",undefined,key)).status).toBe(429);
  expect((await f.api("","POST",f.draft)).status).toBe(201);
  f.next();
  expect((await f.api(item,"DELETE",undefined,key)).status).toBe(200);
  f.sql.close();
});

test("encrypted paged backup and recovery preserve IDs, credits, reports and private removal keys",async()=>{
  const f=fixture(),target=fixture();
  const source=operator(f),destination=operator(target);
  const {edition,key}=await (await f.api("","POST",f.draft)).json();
  for(let i=0;i<8;i++)await f.api("","POST",{...f.draft,parent:edition.id});
  const page=await source("backup");
  expect(page.before).toBeTruthy();
  await f.api("?id="+edition.id,"POST");
  await expect(source("backup",undefined,{before:String(page.before),revision:String(page.revision)})).rejects.toThrow(/changed/);
  const snapshot=await cli.snapshot(source,true);
  expect(snapshot.items).toHaveLength(9);
  expect(JSON.stringify(snapshot)).not.toContain(key);
  const encrypted=cli.seal(snapshot,archiveKey);
  expect(encrypted.toString()).not.toContain(f.draft.design.title);
  expect(()=>cli.unseal(encrypted,secret)).toThrow();
  const tampered=Buffer.from(encrypted);
  tampered[tampered.length-1]^=1;
  expect(()=>cli.unseal(tampered,archiveKey)).toThrow();
  const decoded=cli.unseal(encrypted,archiveKey);
  expect((await cli.recover(destination,decoded,false)).missing).toBe(9);
  expect((await (await target.api()).json()).items).toHaveLength(0);
  expect((await cli.recover(destination,decoded,true)).restored).toBe(9);
  expect((await cli.recover(destination,decoded,true)).present).toBe(9);
  expect(await (await target.api()).json()).toEqual(await (await f.api()).json());
  expect((await destination("reports")).total).toBe(1);
  expect((await target.api("?id="+edition.id,"DELETE",undefined,key)).status).toBe(200);
  expect((await cli.recover(destination,decoded,true)).withdrawn).toBe(1);
  expect((await target.api("?id="+edition.id)).status).toBe(404);
  f.sql.close();target.sql.close();
});

test("preflight rejects malformed or conflicting snapshots before any missing rows are restored",async()=>{
  const f=fixture(),target=fixture();
  const call=operator(target);
  await f.api("","POST",f.draft);
  await f.api("","POST",f.draft);
  const snapshot=await cli.snapshot(operator(f),true);
  const bad={...snapshot,items:[snapshot.items[0],{body:"bad"}]};
  await expect(cli.recover(call,bad,true)).rejects.toThrow(/recover/);
  expect((await (await target.api()).json()).items).toHaveLength(0);
  await target.api("","POST",target.draft);
  await expect(cli.recover(call,snapshot,true)).rejects.toThrow(/Conflicting/);
  expect((await (await target.api()).json()).items).toHaveLength(1);
  f.sql.close();target.sql.close();
});
