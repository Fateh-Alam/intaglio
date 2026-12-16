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
  return {sql,api,draft,next:()=>{now+=3600000}};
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
