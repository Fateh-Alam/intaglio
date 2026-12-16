"use client";
import {useEffect,useMemo,useState} from "react";
import {FILM_EMULATIONS} from "../../lib/filmEmulations";
import type {EditorSettings} from "../../types/editor";
import {usePrints,usePhoto} from "./prints";
import {AfterHeading} from "./AfterHeading";
import {playEditorSound} from "../../ui/feedback";

const opening=["kodak_portra_400","kodak_tri_x_400","fuji_superia_400","cinestill_800t"];
function draw(ids:string[]) {
  const pool=ids.slice();
  for(let i=pool.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [pool[i],pool[j]]=[pool[j],pool[i]];
  }
  return pool.slice(0,4);
}
export function BlindDate({win,active}:{win:(look:EditorSettings,press:boolean)=>void;active:boolean}){
  const source=usePhoto();
  const [ids,setIds]=useState(()=>draw(opening));
  const [votes,setVotes]=useState<number[]>([]);
  const [seed,setSeed]=useState(0);
  const frames=useMemo(()=>ids.map(filmEmulation=>({...source.settings,filmEmulation,
    filmEmulationStrength:1,filmStock:null,appliedRecipeId:null,recipeIntensity:1})),[ids,source.settings]);
  const {images,error,count,ready}=usePrints(source,frames,860);
  const filmEnabled=source.gradeGraph.nodes.some(n=>n.kind==="film" && n.enabled && n.opacity>0 &&
    !Object.hasOwn(n.params,"filmEmulation") && !Object.hasOwn(n.params,"filmEmulationStrength"));
  const round=votes.length;
  const pair=round===0?[0,1]:round===1?[2,3]:round===2?votes:[votes[2]];
  const names=ids.map(id=>FILM_EMULATIONS.find(f=>f.id===id)!.name);
  function vote(index:number){
    if(!ready||!filmEnabled||round>=3)return;
    setVotes([...votes,index]);playEditorSound(round===2?"develop":"save");
  }
  useEffect(()=>{
    if(!active)return;
    function press(e:KeyboardEvent){
      if(e.altKey||e.metaKey||e.ctrlKey||e.repeat||round===3)return;
      if(e.key.toLowerCase()==="a")vote(pair[0]);
      if(e.key.toLowerCase()==="b")vote(pair[1]);
    }
    window.addEventListener("keydown",press);
    return ()=>window.removeEventListener("keydown",press);
  });
  return <section className="ah-edition ah-date">
    <div className="ah-duel" key={seed+"-"+round} data-reveal={round===3}>
      {!filmEnabled || error || !ready ? <p role="status">{!filmEnabled?"Enable Film in Grade without a stock override to play.":error||"Developing the lineup · "+count+" / 4"}</p>:
        pair.map((n,i)=>{
          const letter=i?"B":"A";
          return <button type="button" key={n} aria-label={round===3?names[n]:"Choose print "+letter}
            disabled={round===3} onClick={()=>vote(n)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={images[n].src} alt="" draggable={false}/>
            <span>{round===3?names[n]:letter}</span>
          </button>
        })}
    </div>
    <div className="ah-edition-panel">
      <AfterHeading name="Blind Date"/>
      <div className="ah-round" aria-label={"Round "+Math.min(round+1,3)+" of 3"}>{[0,1,2].map(i=><i key={i} data-lit={i<=round}/>)}</div>
      {round===3?<><h3 aria-live="polite">{names[votes[2]]}</h3><p>You picked it twice. Also in the running were {names.filter((_,i)=>i!==votes[2]).join(", ")}.</p>
        <div className="ah-decide">
          <button onClick={()=>win(frames[votes[2]],true)}>Put it on the box →</button>
          <button onClick={()=>win(frames[votes[2]],false)}>Apply film and close</button>
          <button onClick={()=>{setIds(draw(FILM_EMULATIONS.filter(f=>f.id!=="none").map(f=>f.id)));setVotes([]);setSeed(seed+1)}}>Deal four more</button>
        </div></>:<>
        <h3 aria-live="polite">{["Which print would you keep?","Now these two.","One last pick."][round]}</h3>
        <p>Four mystery film stocks on your photograph. Pick a print with A or B. The winners meet in the final.</p>
        <p>The original edit stays put until you apply the winner.</p>
        {!!round&&<div className="ah-decide"><button onClick={()=>setVotes(votes.slice(0,-1))}>Undo pick</button></div>}
      </>}
    </div>
  </section>
}
