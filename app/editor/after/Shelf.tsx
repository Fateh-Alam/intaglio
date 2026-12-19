"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { IconArrowLeft,IconArrowRight,IconDownload,IconLink } from "@tabler/icons-react";
import { applyEdition, editionId, publicLook, type Edition, type Submission } from "../../lib/editions";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { Box } from "./Box";
import { AfterHeading } from "./AfterHeading";
import { publicPhoto, usePrints } from "./prints";
import { downloadEdition,flagEdition,getEdition,localShelf,ownerKey,ParentUnavailable,page,publicLink,publish,withdraw,type ReportReason } from "./exchange";
import { papers } from "./edition";
import "./shelf.css";

function issue(e:unknown) {
  return e instanceof Error && !(e instanceof TypeError) ? e.message : "The shelf is offline. Local editing and recipe files still work.";
}
function stock(look:Submission["look"]){
  return FILM_EMULATIONS.find(f=>f.id===look.filmEmulation && f.id!=="none")?.name ?? "Custom grade";
}

const originals=[DEFAULT_SETTINGS];
function ComparePrint({print}:{print:HTMLImageElement}){
  const {images,error}=usePrints(publicPhoto,originals,960);
  const original=images[0];
  const canvas=useRef<HTMLCanvasElement>(null);
  const [split,setSplit]=useState(50);
  useEffect(()=>{
    const surface=canvas.current;
    const ctx=surface?.getContext("2d");
    if(!surface || !ctx || !original)return;
    const w=surface.width,h=surface.height,x=Math.round(w*split/100);
    ctx.drawImage(print,0,0,w,h);
    if(x>0)ctx.drawImage(original,0,0,x/w*original.naturalWidth,original.naturalHeight,0,0,x,h);
    if(x>0 && x<w){
      ctx.fillStyle="#fffdf2";
      ctx.fillRect(x-1,0,2,h);
    }
  },[original,print,split]);
  if(!original)return <span role="status">{error || "Developing original…"}</span>;
  return <div className="shelf-compare">
    <canvas ref={canvas} width={print.naturalWidth} height={print.naturalHeight} aria-label="Firebird before and after the recipe"/>
    <label>Original<input type="range" min={0} max={100} value={split}
      aria-label="Compare original and recipe" aria-valuetext={split+"% original"}
      onChange={e=>setSplit(e.target.valueAsNumber)}/>Recipe</label>
  </div>;
}

function Artwork({draft}:{draft:Submission}){
  const frames=useMemo(()=>[applyEdition(DEFAULT_SETTINGS,draft.look)],[draft.look]);
  const {images,error}=usePrints(publicPhoto,frames,960);
  const ink=papers[draft.design.paper];
  const [compare,setCompare]=useState(false);
  return <div className="sg-edition-stage" style={{backgroundColor:ink.paper}}>
    {images[0]?compare?<ComparePrint print={images[0]}/>:<Box design={draft.design} image={images[0]} look={stock(draft.look)} />:
     <span role="status">{error || "Developing Firebird…"}</span>}
    {images[0]&&<button className="shelf-switch" onClick={()=>setCompare(!compare)}>{compare?"Back to box":"Compare on Firebird"}</button>}
    {!compare&&<small>{localShelf()?"Local preview · ":""}Firebird · Drag to turn</small>}
  </div>
}

function OpenEdition({select}:{select:(id:string)=>void}) {
  const [link,setLink]=useState("");
  const [invalid,setInvalid]=useState(false);
  return <details className="shelf-open">
    <summary>Open a shared recipe</summary>
    <form onSubmit={event=>{
      event.preventDefault();
      let candidate=link.trim();
      if(!editionId(candidate)){
        try{
          const url=new URL(candidate);
          candidate=url.pathname.replace(/\/$/,"")==="/recipes"?url.searchParams.get("id")??"":"";
        } catch { candidate=""; }
      }
      // Extract an ID only. Never navigate to or fetch the pasted URL.
      if(editionId(candidate))select(candidate);else setInvalid(true);
    }}>
      <label>Recipe link or ID<input value={link} maxLength={512} autoComplete="off" onChange={e=>{setLink(e.target.value);setInvalid(false)}}/></label>
      <button type="submit" disabled={!link.trim()}>Open edition</button>
      {invalid && <p role="alert">Paste a link from Recipe Shelf or the 32-character edition ID.</p>}
    </form>
  </details>
}

function Share({edition}:{edition:Edition}) {
  const [copied,setCopied]=useState("");
  const url=publicLink(edition.id);
  return <div><button type="button" onClick={async()=>{
    try{await navigator.clipboard.writeText(url);setCopied("Link copied")}catch{setCopied(url)}
  }}><IconLink size={16}/>Copy link</button>
  {copied && <p role="status" className="shelf-link">{copied} · Paste it into Recipe Shelf → Open a shared recipe.</p>}</div>
}

export function Publish({draft,back,show,onBusy}:{draft:Submission;back:()=>void;show:(id:string)=>void;onBusy:(busy:boolean)=>void}) {
  const [author,setAuthor]=useState("");
  const [reveal,setReveal]=useState(false);
  const [consent,setConsent]=useState(false);
  const [missingParent,setMissingParent]=useState(false);
  const [detached,setDetached]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [saved,setSaved]=useState<Awaited<ReturnType<typeof publish>>>();
  const frames=useMemo(()=>[applyEdition(DEFAULT_SETTINGS,draft.look)],[draft.look]);
  const {images,error:renderError}=usePrints(publicPhoto,frames,1024);
  return <section className="sg-shelf sg-publish">
    <div className="sg-edition-stage" style={{backgroundColor:papers[draft.design.paper].paper}}>
      {images[0]?<Box design={draft.design} image={images[0]} look={stock(draft.look)}/>:<span role="status">{renderError||"Preparing public artwork…"}</span>}
      <small>Public cover · Firebird</small>
    </div>
    <div className="sg-edition-details">
      <AfterHeading name={saved?"On the shelf":"Publish recipe"}/>
      {saved?<><p>{localShelf()?"Anyone using this Mac’s local link can":"Anyone with Silvergrain can use your link in Recipe Shelf to"} download and remix <strong>{saved.edition.design.title}</strong>.</p>
        <Share edition={saved.edition}/>
        <label>Private removal key<input type={reveal?"text":"password"} autoComplete="off" readOnly onFocus={e=>e.target.select()} value={saved.key}/></label>
        <button onClick={()=>setReveal(!reveal)}>{reveal?"Hide removal key":"Show removal key"}</button>
        <p>Keep a private copy before leaving this screen. Anyone with this key can take your edition down.</p>
        <button className="shelf-action" onClick={()=>show(saved.edition.id)}>View edition <IconArrowRight size={16}/></button>
      </>:<>
        <p><strong>{draft.design.title}</strong> · {stock(draft.look)}{draft.parent?(detached?" · No link to original":" · Remix with credit"):""}</p>
        <p>{localShelf()?"Local preview · These links work on this Mac only.":"Everyone can see this box, title, byline and global look."} Firebird is the cover photo. Your own photograph stays on this device.</p>
        <details><summary>What’s in the recipe?</summary><p>Colour, curves, film, optics and global effects. Your photograph, metadata, text, masks, custom glyphs, LUT files, layer graph and extra exposures stay here.</p></details>
        <label>Artist name · optional<input placeholder="Anonymous" autoComplete="off" value={author} maxLength={32} disabled={busy}
          onChange={e=>{setAuthor(e.target.value);setConsent(false)}}/></label>
        <p>Downloads include the byline. People keep their copies and remixes even if you unpublish.</p>
        <label className="shelf-consent"><input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>
          <span>I can publish as <bdi>{author.trim()||"Anonymous"}</bdi> and give everyone permission to use, download and publish remixes of this look.</span></label>
        {error && <p role="alert">{error}</p>}
        {missingParent && !detached && <button onClick={()=>{setDetached(true);setConsent(false);setError("")}}>Continue without the original link</button>}
        <button className="shelf-action" disabled={!consent||busy||!images[0]||(missingParent&&!detached)} onClick={async()=>{
          setBusy(true);onBusy(true);setError("");
          try{setSaved(await publish({...draft,parent:detached?null:draft.parent,author:author.trim()||"Anonymous"}))}
          catch(e){if(e instanceof ParentUnavailable)setMissingParent(true);setError(issue(e))}finally{onBusy(false);setBusy(false)}
        }}>{busy?"Publishing…":"Publish to Silvergrain"}</button>
      </>}
      <button type="button" disabled={busy} onClick={back}>Back to Recipe Press</button>
    </div>
  </section>;
}

function Credit({id,select}:{id:string;select:(id:string)=>void}){
  const [credit,setCredit]=useState("");
  useEffect(()=>{
    const abort=new AbortController();
    void getEdition(id,abort.signal).then(parent=>{
      if(!abort.signal.aborted)setCredit(parent.design.title+" by "+parent.author);
    }).catch(()=>{ /* The original may have been withdrawn. */ });
    return ()=>abort.abort();
  },[id]);
  return <button aria-label="See the original edition" onClick={()=>select(id)}>
    <IconArrowLeft size={16}/>{credit?"Remixed from "+credit:"See the original edition"}
  </button>
}

function Details({item,choose,select,reload}:{item:Edition;choose?:(item:Edition,remix:boolean)=>void;select:(id:string)=>void;reload:()=>void}){
  const [message,setMessage]=useState("");
  const [removing,setRemoving]=useState(false);
  const [busy,setBusy]=useState(false);
  const [key,setKey]=useState(()=>ownerKey(item.id)??"");
  const [reported,setReported]=useState(false);
  const [reporting,setReporting]=useState(false);
  const [reason,setReason]=useState<ReportReason>("other");
  const run=async(fn:()=>Promise<void>)=>{
    setBusy(true);setMessage("");
    try{await fn()}catch(e){setMessage(issue(e))}finally{setBusy(false)}
  };
  return <div className="sg-edition-details">
    <div><h2><bdi>{item.design.title}</bdi></h2><p>by <strong><bdi>{item.author}</bdi></strong> · {new Date(item.published).toLocaleDateString()}</p></div>
    {choose && <OpenEdition select={select}/>}
    {item.parent && <Credit id={item.parent} select={select}/>}
    <dl className="shelf-facts">
      <div><dt>Stock</dt><dd>{stock(item.look)}</dd></div>
      <div><dt>Paper</dt><dd>{papers[item.design.paper].name}</dd></div>
      <div><dt>Exposure</dt><dd>{Number(item.look.brightness).toFixed(2)} EV</dd></div>
      <div><dt>Effects</dt><dd>{item.look.creativeEffects?.length??0}</dd></div>
    </dl>
    {choose ? <>
      <p>Apply the global look to your photo. Crop, masks and lettering stay in place. Undo takes you back.</p>
      <button className="shelf-action" onClick={()=>choose(item,false)}>Use this look</button>
      <button onClick={()=>choose(item,true)}>Remix in Recipe Press</button>
    </>:<>
      <a className="shelf-action" href={"/editor?edition="+item.id}>Use on my photo <IconArrowRight size={16}/></a>
      <a href={"/editor?sample=1&remix="+item.id}>Remix on Firebird</a>
    </>}
    <div className="shelf-tools">
      <button disabled={busy} onClick={()=>run(async()=>{await downloadEdition(item)})}><IconDownload size={16}/>Save .slvr</button>
      <Share edition={item}/>
    </div>
    <div className="shelf-tools minor">
      <button disabled={busy} aria-expanded={removing} onClick={()=>{setRemoving(!removing);setReporting(false);setMessage("")}}>{ownerKey(item.id)?"Unpublish":"Remove with key"}</button>
      <button disabled={busy||reported} aria-expanded={reporting} onClick={()=>{setReporting(!reporting);setRemoving(false);setMessage("")}}>{reported?"Reported":reporting?"Cancel report":"Report"}</button>
    </div>
    {reporting && <>
      <label>What should we review?
        <select value={reason} disabled={busy} onChange={e=>setReason(e.target.value as ReportReason)}>
          <option value="other">Other concern</option>
          <option value="spam">Spam</option>
          <option value="rights">Credit or permission</option>
          <option value="abuse">Abusive title or byline</option>
        </select>
      </label>
      <p>A reviewer receives the edition ID and reason. The edition stays visible during review.</p>
      <button disabled={busy} onClick={()=>run(async()=>{await flagEdition(item.id,reason);setReporting(false);setReported(true);setMessage("Flagged for review.")})}>Send report</button>
    </>}
    {removing && <><label>Private removal key<input type="password" value={key} onChange={e=>setKey(e.target.value.trim())}/></label>
      <p>Removes this edition. Existing downloads and remixes will stay with their creators.</p>
      <button disabled={busy||!editionId(key)} onClick={()=>run(async()=>{await withdraw(item.id,key);reload()})}>Confirm removal</button></>}
    {message && <p role="status">{message}</p>}
  </div>
}

// A real downloadable studio look keeps an empty shelf useful. It is never
// inserted into the community database or counted as a published edition.
const starter:Submission={
  design:{title:"Blue Shift",paper:1,variant:2},parent:null,author:"Silvergrain",
  look:publicLook({...DEFAULT_SETTINGS,filmEmulation:"cinestill_800t",temperature:-.34,
    halation:.37,contrast:.16,grain:.14,vibrance:.22}),
};
function Starter({create,select}:{create?:()=>void;select:(id:string)=>void}) {
  const [failed,setFailed]=useState(false);
  return <section className="sg-shelf">
    <Artwork draft={starter}/>
    <div className="sg-edition-details">
      <div><h2>Blue Shift</h2><p>Studio sample · Silvergrain</p></div>
      <p>Tungsten 800T cools the shadows. A little halation warms up the bright edges. Turn the box to see the print.</p>
      <button onClick={()=>void downloadEdition(starter).catch(()=>setFailed(true))}><IconDownload size={16}/>Save sample .slvr</button>
      {failed&&<p role="alert">Couldn’t save this sample. Try again.</p>}
      {create && <OpenEdition select={select}/>}
      <p>The community shelf is empty. Make the first edition with a look of your own.</p>
      {create?<button className="shelf-action" onClick={create}>Open Recipe Press</button>:<a className="shelf-action" href="/editor?sample=1&press=1">Make an edition on Firebird</a>}
    </div>
  </section>;
}

export function Shelf({id,choose,create}:{id?:string;choose?:(item:Edition,remix:boolean)=>void;create?:()=>void}){
  const [cursor,setCursor]=useState<{id?:string;before?:number;trail:number[]}>({id,trail:[]});
  const [selected,setSelected]=useState(0);
  const [data,setData]=useState<{cursor:typeof cursor;items:Edition[];before?:number|null;error?:string}>();
  const refresh=()=>{setCursor({trail:[]});setSelected(0)};
  useEffect(()=>{
    const controller=new AbortController();
    const signal=controller.signal;
    const load=async()=>{
      try{
        const result=cursor.id?{items:[await getEdition(cursor.id,signal)]}:await page(cursor.before,signal);
        if(!signal.aborted)setData({...result,cursor});
      }catch(e){if(!signal.aborted)setData({cursor,items:[],error:issue(e)})}
    };
    void load();
    return ()=>controller.abort();
  },[cursor]);
  if(data?.cursor!==cursor)return <div className="shelf-empty" role="status">Opening the shelf…</div>;
  const item=data.items[selected];
  if(!item && !data.error && cursor.before)return <div className="shelf-empty">
    <h2>End of the shelf</h2><p>These editions are no longer available.</p>
    <button onClick={refresh}>Browse all editions</button>
  </div>;
  if(!item && !data.error)return <Starter create={create} select={id=>{setSelected(0);setCursor({id,trail:[]})}}/>;
  if(!item)return <div className="shelf-empty">
    <h2>Shelf unavailable</h2>
    <p>{data.error}</p>
    {data.error&&<button onClick={refresh}>{cursor.id?"Browse all editions":"Try again"}</button>}
    {create && <OpenEdition select={id=>{setSelected(0);setCursor({id,trail:[]})}}/>}
    {create?<button onClick={create}>Open Recipe Press</button>:<a href="/editor?sample=1&press=1">Make an edition on Firebird</a>}
  </div>;
  return <section className="sg-shelf">
    <div className="shelf-display">
      <Artwork draft={item}/>
      <div className="shelf-index">
        {cursor.id?<button onClick={refresh}><IconArrowLeft size={16}/>All editions</button>:<>
          {!!cursor.trail.length&&<button aria-label="Newer editions" onClick={()=>{setSelected(0);setCursor({before:cursor.trail.at(-1)||undefined,trail:cursor.trail.slice(0,-1)})}}><IconArrowLeft size={16}/></button>}
          {data.items.map((ed,index)=><button key={ed.id} className="shelf-spine" aria-pressed={selected===index} onClick={()=>setSelected(index)}
            style={{backgroundColor:papers[ed.design.paper].paper,color:papers[ed.design.paper].ink}}>
            <bdi>{ed.design.title}</bdi><bdi>{ed.author}</bdi>
          </button>)}
          {data.before && <button aria-label="Older editions" onClick={()=>{setSelected(0);setCursor({before:data.before!,trail:[...cursor.trail,cursor.before??0]})}}><IconArrowRight size={16}/></button>}
        </>}
      </div>
    </div>
    <Details item={item} key={item.id} choose={choose} select={id=>{setSelected(0);setCursor({id,trail:[]})}} reload={refresh}/>
  </section>;
}
