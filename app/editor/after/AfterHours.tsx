"use client";
import {useContext,useLayoutEffect,useMemo,useRef,useState} from "react";
import {IconBook,IconBox,IconBrush,IconHeart,IconLibrary,IconX} from "@tabler/icons-react";
import {FILM_EMULATIONS} from "../../lib/filmEmulations";
import {applyEdition,submission,type Edition,type Submission} from "../../lib/editions";
import {askConfirm,showError} from "../../lib/platform";
import type {EditorSettings} from "../../types/editor";
import {FeedbackContext} from "../../ui/Interface";
import {useShell,type AfterTab} from "../shell/useShell";
import {useEditorState} from "../hooks/useEditorState";
import {DEFAULT_SETTINGS,serializeEditorSettings} from "../pageTypes";
import {TimeBrush} from "./TimeBrush";
import {BlindDate} from "./BlindDate";
import {Press} from "./Press";
import {Zine} from "./Zine";
import {Publish,Shelf} from "./Shelf";
import {editionTitle,type Design} from "./edition";
import {usePhoto,usePrints} from "./prints";
import "./after.css";

const tabs=[
  ["time","Time Brush",IconBrush],["blind","Blind Date",IconHeart],["press","Recipe Press",IconBox],
  ["zine","Pocket Zine",IconBook],["shelf","Recipe Shelf",IconLibrary],
] as const;

type SessionProps = {linkedEdition?:string;clearLink:()=>void};
type PressState = {design:Design;parent:string|null};
export default function AfterHours(props:SessionProps){
  const {after}=useShell();
  const {settings,recipeBox,setRecipeBox}=useEditorState();
  const box=recipeBox ?? {
    design:{title:FILM_EMULATIONS.find(f=>f.id===settings.filmEmulation&&f.id!=="none")?.name || "After Hours",paper:0,variant:0},
    parent:null
  };
  if(!after)return null;
  return <Session {...props} tab={after} box={box} setBox={setRecipeBox}/>;
}

function Session({linkedEdition,clearLink,tab,box,setBox}:SessionProps & {tab:AfterTab;box:PressState;setBox:(input:PressState)=>void}){
  const {setAfter,cropDraft}=useShell();
  const {settings,commitSettings,handleSaveRecipe}=useEditorState();
  const feedback=useContext(FeedbackContext);
  const [art,setArt]=useState<HTMLImageElement>();
  const [publishing,setPublishing]=useState<Submission>();
  const [busy,setBusy]=useState(false);
  const [id,setId]=useState(linkedEdition);
  const [painted,setPainted]=useState(tab==="time");
  const dialog=useRef<HTMLDialogElement>(null);
  const {design,parent}=box;
  useLayoutEffect(()=>{
    const panel=dialog.current!;
    panel.showModal();
    return ()=>panel.close();
  },[]);
  useLayoutEffect(()=>{
    const panel=dialog.current!;
    panel.querySelector(".ah-content")?.scrollTo(0,0);
    const selected=panel.querySelector<HTMLButtonElement>("[aria-current=page]");
    selected?.focus({preventScroll:true});
    selected?.scrollIntoView({block:"nearest",inline:"nearest"});
  },[tab,publishing]);
  const close=()=>{clearLink();setAfter(null)};
  async function mayClear(){
    return !dialog.current?.querySelector('.ah-time[data-dirty=true]') ||
      await askConfirm("Discard the unsaved Time Brush strokes?",{confirmLabel:"Discard strokes"});
  }
  function open(next:AfterTab){
    if(busy)return;
    if(next==="time")setPainted(true);
    setPublishing(undefined);
    setAfter(next);
  }
  async function quit(){
    if(busy||dialog.current?.querySelector(".ah-dark"))return;
    if(publishing){setPublishing(undefined);return}
    if(await mayClear())close();
  }
  function publishLook(){
    try{
      setPublishing(submission({author:"Anonymous",design:{...design,title:editionTitle(design.title)},parent,look:settings}));
    }catch(e){void showError(e instanceof Error?e.message:"Could not prepare this recipe.")}
  }
  async function apply(look:EditorSettings,press:boolean,edition?:Edition){
    if(!await mayClear()||!dialog.current?.isConnected)return;
    setPainted(false);setArt(undefined);
    const film=FILM_EMULATIONS.find(f=>f.id===look.filmEmulation)?.name??"Film";
    const title=edition?.design.title??film;
    commitSettings(look,"Apply look · "+title);
    setBox({design:edition?{...edition.design,title:(title.slice(0,16).replace(/\p{Cs}$/u,"")+" · Remix")}:{...design,title:film},parent:edition?.id??parent});
    if(press)open("press");else close();
  }
  async function sendPrint(canvas?:HTMLCanvasElement){
    if(!canvas){setArt(undefined);open("press");return}
    try{
      const image=new Image();
      image.src=canvas.toDataURL("image/png");
      await image.decode();
      if(!dialog.current?.isConnected)return;
      setArt(image);open("press");
    }catch{void showError("Couldn’t prepare the painted artwork. Try saving a print instead.")}
  }
  return <dialog className="ah-dialog ui-root" data-mode={feedback?"tactile":"classic"} aria-modal="true" aria-label="After Hours" ref={dialog}
    onCancel={e=>{e.preventDefault();void quit()}}
    onKeyDown={e=>{if(tab!=="blind"&&tab!=="time")e.stopPropagation()}}
    onClick={e=>{if((e.target as Element).closest("button"))feedback?.play("key")}}>
    <header className="ah-bar">
      <strong>After Hours</strong>
      <nav aria-label="After Hours tools">
        {tabs.map(([key,label,Icon])=><button type="button" key={key} disabled={busy}
          aria-current={tab===key?"page":undefined} onClick={()=>open(key)}><Icon size={17}/>{label}</button>)}
      </nav>
      <button type="button" aria-label="Close After Hours" disabled={busy} onClick={()=>void quit()}><IconX size={19}/></button>
    </header>
    <div className="ah-content">
      {cropDraft?<div className="shelf-empty">Finish or cancel the crop first.</div>:<>
        {painted && <div className="ah-paint" hidden={tab!=="time"}><TimeBrush onBusy={setBusy} active={tab==="time"} onClose={close} onPress={sendPrint}/></div>}
        {tab==="blind" && <BlindDate win={apply} active/>}
        {publishing?<Publish draft={publishing} back={()=>setPublishing(undefined)} onBusy={setBusy}
            show={value=>{setId(value);open("shelf")}}/>:
          (tab==="press"||tab==="zine") && <Printed art={art} design={design} zine={tab==="zine"} open={open}
            onDesign={d=>setBox({...box,design:d})} onPublish={publishLook}
            save={()=>void handleSaveRecipe({name:editionTitle(design.title),description:"Silvergrain Recipe Press",settings:serializeEditorSettings(settings),box})}/>}
        {tab==="shelf" && <Shelf id={id} choose={(item,press)=>void apply(applyEdition(settings,item.look),press,item)} create={()=>open("press")}/>}
      </>}
    </div>
  </dialog>;
}

// Pin all six exposures to the same geometry so the zine reads like one print.
function Printed({design,zine,art,open,onDesign,onPublish,save}:{
  design:Design;zine:boolean;art?:HTMLImageElement;open:(tab:AfterTab)=>void;
  onDesign:(d:Design)=>void;onPublish:()=>void;save:()=>void;
}){
  const source=usePhoto();
  const {settings}=source;
  const frames=useMemo(()=>{
    if(!zine)return art?[]:[settings];
    const base={...DEFAULT_SETTINGS,crop:settings.crop,rotate:settings.rotate,zoom:settings.zoom,
      keystoneH:settings.keystoneH,keystoneV:settings.keystoneV,lensDistortion:settings.lensDistortion};
    return [base,settings,{...settings,temperature:Math.min(2.4,settings.temperature+.55),tint:.15},
      {...settings,temperature:Math.max(-4,settings.temperature-.68),brightness:Math.max(-5,settings.brightness-.28)},
      {...settings,filmEmulation:"kodak_tri_x_400",filmEmulationStrength:1,filmStock:null}];
  },[settings,zine,art]);
  const {images,count,ready,error}=usePrints(source,frames,1440);
  if(!ready)return <p className="ah-progress" role="status">{error||"Developing prints · "+count+" / "+frames.length}</p>;
  if(zine)return <Zine design={design} images={[...images,art??images[1]]} onPress={()=>open("press")}/>;
  const look=FILM_EMULATIONS.find(f=>f.id===settings.filmEmulation&&f.id!=="none")?.name??"Custom grade";
  return <Press painted={!!art} image={art??images[0]} design={design} look={look} onDesign={onDesign} onSave={save} onPublish={onPublish} onZine={()=>open("zine")}/>;
}
