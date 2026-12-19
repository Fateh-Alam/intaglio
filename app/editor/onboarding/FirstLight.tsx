"use client";

import { memo, useCallback, useEffect, useMemo, useLayoutEffect, useRef, useState, type KeyboardEvent, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import { IconArrowRight, IconPlayerPlayFilled, IconPlayerPauseFilled, IconRotateClockwise, IconVolume, IconVolumeOff, IconPhoto, IconChevronRight } from "@tabler/icons-react";
import { SilvergrainLockup } from "../../components/brand/SilvergrainMark";
import { ModeMark } from "../../ui/ModeMark";
import { savedInterface, titles, type InterfaceMode } from "../../ui/Interface";
import { flag, setFlag } from "../../ui/localPreferences";
import { irisTransition } from "../../ui/irisTransition";
import { DevSlider } from "../../ui/DevSlider";
import { EV, formatSliderValue } from "../../ui/sliderValues";
import { PrintStudio } from "./PrintStudio";
import { Aperture } from "./Aperture";
import { frameSampler, PLAYBACK_RATE, START } from "./tempo";
import { ClayTitle } from "./ClayTitle";
import { PaperBurst } from "./PaperBurst";
import { Negative } from "./Negative";
import { transition } from "./Emulsion";
import { negativeSettings, posterGrade, type Look } from "./looks";
import { Overture } from "./Overture";
import { sequence, LEAD, BEAT, END, duration, Contents, Caption, Illustration, type Frame } from "./Projection";
import { shotSettings } from "./shots";
import { OpeningScore } from "./score";
import { loadSeal, openSeal, forgetPhrase, type Keepsake } from "./keepsake";
import {camera} from "./camera";
import { prepareSelections } from "./SelectionFilm";
import {OnNegative, Ribbon, Super, Table} from "./Tracking";
import "./opening.css";
import "./tracking.css";
import "./studio.css";

export type IntroExit = {mode?: InterfaceMode} & (
  {kind:"sample"; settings:ReturnType<typeof negativeSettings>} | {kind:"close"|"open"}
);
type Props = {exit:(result:IntroExit)=>void; linkPhrase:string|null; hasPhoto:boolean};
type Scene = "opening"|"light"|"colour"|"style";
// The dimensional studies cover the live surface. Keep a single, stable
// original behind them. Redrawing hidden WebGL buffers queues work until the
// next visible frame and can stall the entire camera on slower renderers.
const originalFrame = negativeSettings(0,"clean");
const CUT=5000;
const openingNegative = negativeSettings(-.87, "clean");
const progressAt = (ms:number) => (ms - START) / (END - START);
// Keep the preloaded strip mounted, but skip reconciling a hidden WebGL
// surface through the first two minutes of the film.
const FilmStrip = memo(Ribbon);
const FilmNegative = memo(Negative);
const reelMarks = sequence.map((shot, index) => shot.reel !== sequence[index - 1]?.reel
  ? <b key={shot.reel} style={{left: 100 * progressAt(LEAD + index * BEAT) + "%"}} />
  : null);
const ease=(n:number)=> { const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t); };

export default function FirstLight({exit, linkPhrase, hasPhoto}:Props) {
  const dialog=useRef<HTMLDialogElement>(null);
  const lockup=useMemo(()=><SilvergrainLockup size={36}/>,[]);
  const [music]=useState(()=>new Overture());
  const [index,setIndex]=useState(false);
  const [extra,setExtra]=useState<Frame|null>(null);
  const [score]=useState(()=>new OpeningScore());
  const [sound,setSound]=useState(()=>flag("firstLightSound"));
  const [mode,setMode]=useState<InterfaceMode>(()=>savedInterface()??"tactile");
  const [scene,setScene]=useState<Scene>("opening");
  const [paused,setPaused]=useState(false);
  const [ev,setEv]=useState(.65);
  const [look,setLook]=useState<Look>("amber");
  const [original,setOriginal]=useState(false);
  const [keepsake,setKeepsake]=useState<Keepsake|null>(null);
  const [entry,setEntry]=useState(false);
  const press=useRef<number|undefined>(undefined);
  const [time,setTime]=useState(START);
  const [reward,setReward]=useState(false);
  const [peel,setPeel]=useState(false);
  const [stamp,setStamp]=useState(0);
  const [hoverTime,setHoverTime]=useState<number|null>(null);
  const clock=useRef(START);
  const [seek,setSeek]=useState(0);
  const [preroll,setPreroll]=useState(true);
  const wasPlaying=useRef(false);
  const scrubbing=useRef(false);
  const pausedBeforeMenu=useRef(false);
  const [still,setStill]=useState(()=>flag("reduceMotion") || matchMedia("(prefers-reduced-motion: reduce)").matches);
  const playing=scene==="light"||scene==="colour";
  const final=scene==="style";
  const title=playing&&time<0&&!extra;
  const opening=scene==="opening";
  const plain=final&&mode==="classic";
  const style=final?mode:undefined;
  const position=(time-LEAD)/BEAT;
  const current=playing?(extra??sequence[Math.floor(position)]):undefined;
  const fraction=(extra||still) ? .82 : position-Math.floor(position);
  // Prepare the two sample masks while the grading instruments are in view.
  // The negative and its masks belong only to this mounted tour.
  const needsSelections = playing && time >= 64_000 && time < 100_000;
  useEffect(() => {
    if (needsSelections) return prepareSelections();
  }, [needsSelections]);
  const previewEV=playing?(still?.65:Math.round(100*(-.87+1.52*ease((time-660)/4100)))/100):ev;
  const previewLook=playing?(time<CUT?"clean":time<7750?"silver":"amber"):look;

  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    node.focus();
    const motion=matchMedia("(prefers-reduced-motion: reduce)");
    const change=()=>setStill(flag("reduceMotion") || motion.matches);
    const hide=()=>{
      if(!document.hidden)return;
      score.dispose();music.dispose();
      setPaused(true);
      setOriginal(false);
    };
    document.addEventListener("visibilitychange",hide);
    motion.addEventListener("change",change);
    return ()=>{
      clearTimeout(press.current);
      document.removeEventListener("visibilitychange",hide);
      motion.removeEventListener("change",change);
      node.close();
      score.dispose();music.dispose();
    };
  },[score,music]);

  useEffect(()=>{
    // A nested modal makes its parent inert until the chapter list unmounts.
    if(!index && !entry && !keepsake)dialog.current?.focus({preventScroll:true});
  },[index,entry,keepsake]);

  const unlock=useCallback(async (phrase:string)=>{
    const buffer=await loadSeal();
    const opened=buffer&&await openSeal(buffer,phrase);
    if(opened&&dialog.current?.open){
      forgetPhrase();setKeepsake(opened);setEntry(false);setPaused(true);score.dispose();music.dispose();
    }
  },[score,music]);
  useEffect(()=>{
    if(!linkPhrase)return;
    const reveal=window.setTimeout(()=>void unlock(linkPhrase),0);
    return ()=>clearTimeout(reveal);
  },[linkPhrase,unlock]);

  // The film clock is idle before playback and after the final cut.
  useEffect(()=>{
    if(!playing||paused)return;
    const start=performance.now()-clock.current/PLAYBACK_RATE;
    let pending=0;
    const sample = frameSampler(still);
    const frame=(now:number)=>{
      const t=(now-start)*PLAYBACK_RATE;
      if(t>=END){
        clock.current=END;setReward(true);setPeel(!still);
        setTime(END);setScene("style");music.dispose();
        if(sound)score.play("style");
        return;
      }
      if(sound&&clock.current<0&&t>=0)score.play("open");
      if(clock.current<CUT&&t>=CUT){
        setScene("colour");
        if(sound)score.play("colour");
      }
      const cut = (clock.current < 0 && t >= 0) || (clock.current < CUT && t >= CUT);
      if(t >= clock.current && (sample(now) || cut)) {
        clock.current=t;setTime(t);
      }
      pending=requestAnimationFrame(frame);
    };
    pending=requestAnimationFrame(frame);
    return ()=>cancelAnimationFrame(pending);
  },[playing,paused,score,sound,music,seek,still]);

  function play(){
    setPreroll(true);
    setSeek(s=>s+1);clock.current=START;setExtra(null);setIndex(false);
    setTime(START);setPeel(false);setReward(false);setPaused(false);setOriginal(false);setScene("light");
    setEv(.65);setLook("amber");
    if(sound)music.start(START/1000);
    dialog.current?.focus();
  }
  function stop(){
    setExtra(null);
    if(paused&&sound)music.start(clock.current/1000);
    else {score.dispose();music.dispose();}
    setPaused(!paused);
  }
  function jump(ms:number,hold=false){
    setPreroll(false);
    const next=Math.max(START,Math.min(END,ms));
    if(next===END){skip();return;}
    setIndex(false);setExtra(null);
    if(next===START&&!hold){play();return;}
    setSeek(s=>s+1);
    clock.current=next;
    setScene(next<CUT?"light":"colour");
    setPaused(hold);setTime(next);
    score.dispose();music.dispose();
    if(!hold&&sound)music.start(next/1000);
    if(!hold)dialog.current?.focus();
  }
  function chapters(){
    pausedBeforeMenu.current=paused;
    score.dispose();music.dispose();
    setPaused(true);setIndex(true);
  }
  function preview(shot:Frame){
    if(!playing){setScene("colour");clock.current=LEAD;setTime(LEAD);}
    setIndex(false);setPaused(true);setExtra(shot);
    dialog.current?.focus();
  }
  function skip(){
    setPeel(false);
    setExtra(null);setIndex(false);music.dispose();
    if(sound)score.play("style");
    clock.current=END;setTime(END);setScene("style");setPaused(false);
    dialog.current?.focus();
  }
  function toggleSound(){
    if(sound){score.dispose();music.dispose();}
    else if(!paused){if(playing)music.start(clock.current/1000);else score.play("tick");}
    setSound(!sound);setFlag("firstLightSound",!sound);
  }
  function swap(next:InterfaceMode){
    if(next===mode)return;
    if(sound)score.play(next==="tactile"?"personality":"deadass");
    setOriginal(false);
    irisTransition(next,()=>{if(dialog.current?.open)flushSync(()=>setMode(next));});
  }
  function keys(e:KeyboardEvent<HTMLDialogElement>){
    e.stopPropagation();
    if(!index&&!keepsake&&!entry&&playing&&!(e.target instanceof HTMLInputElement)){
      if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
        e.preventDefault();
        const interval = time<0||(time<BEAT&&e.key==="ArrowLeft") ? -START/2 : BEAT;
        jump((Math.floor(time/interval)+(e.key==="ArrowRight"?1:-1))*interval,paused);return;
      }
      if(e.key===" " && !(e.target instanceof HTMLButtonElement)){e.preventDefault();if(!e.repeat)stop();return;}
    }
    if(e.key==="Escape"){
      e.preventDefault();
      if(keepsake||entry){setKeepsake(null);setEntry(false);}
      else if(final)exit({kind:"close"});
      else skip();
    }else if(!entry&&!keepsake&&e.target===e.currentTarget&&(e.key===" "||e.key==="Enter")){
      e.preventDefault();
      if(!e.repeat){if(opening)play();else if(playing)stop();}
    }
  }

  const shotId=current?.id;
  const values=useMemo(()=>shotId==="local"?posterGrade:
    shotId&&["portable","archive","engine"].includes(shotId)?originalFrame:
    shotId?shotSettings(shotId,fraction):undefined,[shotId,fraction]);
  const travel=playing&&!paused&&!still;
  const seconds=Math.max(0,time/1000);
  const titleTime=(time-START)/(1000*PLAYBACK_RATE);
  const releasing=travel&&title&&titleTime<1.28;
  const cue=current?.id??(time<CUT?"first":previewLook);
  const progressInShot=current?fraction:time<CUT?time/CUT:time<7750?(time-CUT)/2750:(time-7750)/2250;
  // Hold a stable transition after the dissolve. A moving illustration over
  // an unchanged grade should not require another editor settings comparison.
  const amount = travel && !title ? transition(cue, progressInShot).progress : undefined;
  const mix = useMemo(() => amount === undefined ? undefined : { id: cue, progress: amount }, [cue, amount]);
  // Developing the three proof textures already happens on the strip.
  // Leave the covered negative at the first stock until the live recipe.
  const behindRibbon=travel&&cue==="film";
  const firstStock=useMemo(()=>shotSettings("film",0),[]);
  const [visible,setVisible]=useState(true);
  useEffect(()=>{
    if(!travel)return;
    let id=0;
    function wake(){
      setVisible(true);
      clearTimeout(id);
      id=window.setTimeout(()=>setVisible(false),2400);
    }
    wake();
    document.addEventListener("pointermove",wake);
    document.addEventListener("keydown",wake);
    return ()=>{
      clearTimeout(id);
      document.removeEventListener("pointermove",wake);
      document.removeEventListener("keydown",wake);
    };
  },[travel]);
  const wide=!travel&&current&&["workspace","object","depth","grunge","local","monochrome","glow","grain","fx:ascii-studio","fx:risograph","exposure","video"].includes(current.id);
  const progress={  "--relief":current?.id==="engine"?Math.max(0,1-fraction*3):1, "--zoom":still||current?1:1.62-.62*ease(time/6100),
    "--drift":travel||still||current?"0%":(-8+8*ease(time/6100))+"%" } as CSSProperties;
  return <dialog ref={dialog} aria-label="First Light" className="op" data-scene={scene} data-travel={travel||undefined} data-title={title||undefined} data-release={releasing||undefined} data-theatre={travel&&!visible||undefined}
    data-extra={extra?true:undefined} data-frame={current?.id} data-wide={wide||undefined} data-presentation={style} data-paused={paused||undefined} style={progress}
    onKeyDown={keys} onCancel={e=>e.preventDefault()}>
    <div className="op-stage">
      <header className="op-head">
        <div className="op-sign" onPointerDown={()=>{press.current=window.setTimeout(()=>setEntry(true),1600);}}
          onPointerUp={()=>clearTimeout(press.current)} onPointerCancel={()=>clearTimeout(press.current)}
          onPointerLeave={()=>clearTimeout(press.current)}>{lockup}</div>
        {!final&&<button type="button" onClick={chapters}>Chapters</button>}
        <button type="button" className="op-sound" aria-label="Sound" aria-pressed={sound} onClick={toggleSound}>
          {sound?<IconVolume size={19}/>:<IconVolumeOff size={19}/>}<span>Sound {sound?"on":"off"}</span>
        </button>
        {final?<button type="button" onClick={play}><IconRotateClockwise size={18}/>Replay film</button>:
          <button type="button" onClick={skip}>Skip film <IconChevronRight size={16}/></button>}
      </header>

      <div className="op-scene" data-release={releasing||undefined}>
        {travel&&(!title||titleTime>8)?<Table time={seconds} frame={current}/>:null}
        <div key="negative" className="op-photo" aria-hidden={opening||title} style={travel?camera(seconds):undefined}>
          <FilmNegative mix={mix} shot={opening||title?openingNegative:behindRibbon?firstStock:values} ev={previewEV} look={previewLook} original={original} setEv={final?setEv:undefined}/>
          {current&&(!travel||!["proofs","history","batch","raw","draft","layout","titles","watermark","video","motion","workspace","geometry","export","curves"].includes(current.id))&&
            <Illustration key={current.id} id={current.id} t={fraction}/>}
          {travel&&!title&&<OnNegative id={cue} time={seconds} t={progressInShot} values={values??{}}/>}
          {final&&peel&&!original&&<div className="fl-peel" aria-hidden onAnimationEnd={()=>setPeel(false)}>
            <PrintStudio id="export" t={1}/>
          </div>}
          {final&&reward&&!plain&&<button className="op-sticker" aria-label="Celebrate again" style={{visibility:original?"hidden":undefined}}
            onClick={()=>{setStamp(s=>s+1);if(sound)score.play("style");}}>
            <svg viewBox="-70 -70 140 140" aria-hidden>
              <defs><path id="stamp-line" d="M-48 0a48 48 0 0 1 96 0"/></defs>
              <text textAnchor="middle"><textPath href="#stamp-line" startOffset="50%">SILVERGRAIN</textPath></text>
              <path d="M-20 28Q0 50 20 28" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round"/>
              <circle cx="-11" cy="25" r="2.8" fill="currentColor"/>
              <path d="M6 24q3-5 8 0" stroke="currentColor" fill="none" strokeWidth="2.6" strokeLinecap="round"/>
            </svg>
            <span>Noice!</span>
          </button>}
          {final&&<div className="op-compare">
            <button onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setOriginal(true);}}
            onPointerUp={()=>setOriginal(false)} onLostPointerCapture={()=>setOriginal(false)}
            onKeyDown={e=>{if(e.key===" "||e.key==="Enter")setOriginal(true);}}
            onKeyUp={()=>setOriginal(false)} onBlur={()=>setOriginal(false)}>Hold for original</button>
          </div>}
          {final&&<div className="op-printline" aria-hidden><b>Firebird</b><span>{original?"Original":look}　{formatSliderValue(original?0:ev,EV)} EV</span></div>}
        </div>
        {opening&&<div className="op-titles">
          <h1>First<br/>Light</h1>
          <p>Follow one photograph from the first stop of light to the final print.</p>
          <button type="button" className="op-main" aria-label="Play film" onClick={play}>
            <i><IconPlayerPlayFilled size={19}/></i>Play film<span className="op-length">{duration(END)}</span>
          </button>
        </div>}
        {(opening||title)&&<ClayTitle seconds={titleTime} still={still} hidden={opening}/>}
        {(opening||releasing)&&<Aperture depart={!opening}/>}
        {!final&&!still&&(preroll||seconds>=119)&&seconds<150&&
          <FilmStrip time={Math.max(124.35,seconds)} paused={!travel||seconds<124.35}/>}
        {travel&&!title&&<Super time={seconds} frame={current} values={values??{}} ev={previewEV}/>}
        {playing&&!travel&&!title&&<div className="op-film">
          <div className="op-negative" data-look={previewLook}/>
          <div className="op-cut" key={"cut-"+(current?.id??previewLook)}/>
          {current&&values?<Caption values={values} expanded={paused} shot={current} key={"caption-"+current.id}/>:scene==="light"?<div className="op-caption" key="light">
            <h1>Out of<br/>the dark<span>.</span></h1>
            <div className="op-meter"><i style={{left:(previewEV+2)*25+"%"}}/></div>
            <p>{formatSliderValue(previewEV,EV)} EV</p>
          </div>:<div className="op-caption" key={previewLook}>
            <h1>{previewLook==="amber"?<>Into<br/>colour<span>.</span></>:<>Down to<br/>silver<span>.</span></>}</h1>
          </div>}
        </div>}
        {final&&<div className="op-final">
          <h1>Choose your controls</h1>
          <p>Both have every tool. Switch anytime.</p>
          <div className="op-pick" role="group" aria-label="Interface">
            <button type="button" aria-label={titles.tactile} aria-pressed={!plain} onClick={()=>swap("tactile")}><ModeMark mode="tactile" size={36} /><span>{titles.tactile}<small>Tactile and playful</small></span></button>
            <button type="button" aria-label={titles.classic} aria-pressed={plain} onClick={()=>swap("classic")}><ModeMark mode="classic" size={36} /><span>{titles.classic}<small>Flat and quiet</small></span></button>
          </div>
          <div className="op-tool ui-root" data-personality={plain?undefined:""}>
            <div className="sg-basic">
              <DevSlider label="Exposure" min={-2} max={2} step={.05} exposureScale display={EV} value={ev} onChange={setEv}/>
            </div>
            <div className="op-try">Try a look</div>
            <div className="op-looks" role="group" aria-label="Look">
              {(["clean","silver","amber"] as const).map(l=><button type="button" key={l} aria-pressed={l===look}
                onClick={()=>{setLook(l);if(sound)score.play("tick");}}><i data-colour={l}/>{l[0].toUpperCase()+l.slice(1)}</button>)}
            </div>
          </div>
          <div className="op-actions">
            {hasPhoto?<button className="op-main" onClick={()=>exit({kind:"close",mode})}>Return to photo <IconArrowRight/></button>:<>
              <button className="op-main" onClick={()=>exit({kind:"open",mode})}><IconPhoto size={21}/>Open a photo</button>
              <button onClick={()=>exit({kind:"sample",mode,settings:negativeSettings(ev,look)})}>Edit this photo <IconArrowRight size={17}/></button>
            </>}
          </div>
        </div>}
      </div>
      {final&&!plain&&!still&&<PaperBurst key={stamp} completed={reward}/>}
      <footer className="op-foot">
        {playing?<><button onClick={stop} aria-label={paused?"Resume film":"Pause film"}>
          {paused?<IconPlayerPlayFilled size={17}/>:<IconPlayerPauseFilled size={17}/>}<span>{paused?"Resume":current?"Pause for tools":"Pause"}</span></button>
          {extra?<button onClick={chapters}>Explore the catalogue</button>:<div className="op-progress" onPointerLeave={()=>setHoverTime(null)}
            onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();setHoverTime(START+(END-START)*Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)));}}>
            {hoverTime!==null&&<span className="op-seek" style={{left:"clamp(6rem, "+100*progressAt(hoverTime)+"%, 100% - 6rem)"}}>
              {hoverTime<LEAD?"Opening":sequence[Math.min(sequence.length-1,Math.floor((hoverTime-LEAD)/BEAT))].title} <time>{duration(hoverTime)}</time>
            </span>}
            <i style={{transform:"scaleX("+progressAt(time)+")"}}/>{reelMarks}
            <input type="range" aria-label="Film position" min={START} max={END} value={Math.round(time/100)*100} step={100}
              aria-valuetext={duration(time)} onChange={e=>jump(e.currentTarget.valueAsNumber,true)}
              onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);scrubbing.current=true;wasPlaying.current=!paused;}}
              onLostPointerCapture={()=>{if(scrubbing.current&&wasPlaying.current&&clock.current<END)jump(clock.current);scrubbing.current=false;}}
              onKeyUp={()=>{if(!scrubbing.current&&wasPlaying.current)jump(clock.current);}}/>
          </div>}
          <span>{duration(time)} / {duration(END)}</span>
        </>:final?<>
          {!hasPhoto&&<button onClick={()=>exit({kind:"close",mode})}>Start empty <IconArrowRight size={16}/></button>}
        </>:null}
      </footer>
      {index&&<Contents at={time} currentFrame={current} jump={jump} preview={preview} close={()=>{setIndex(false);if(playing&&!extra&&!pausedBeforeMenu.current)stop();else if(!playing)setPaused(false);}}/>}
      {entry&&<form className="op-secret" onSubmit={e=>{e.preventDefault();const i=e.currentTarget.elements.namedItem("phrase") as HTMLInputElement;void unlock(i.value);i.value="";}}>
        <input autoFocus type="password" name="phrase" autoComplete="off" aria-label="Passphrase"/>
        <button type="button" onClick={()=>setEntry(false)}>Close</button>
      </form>}
      {keepsake&&<article className="op-gift">
        {keepsake.lines.map((line,i)=><p key={i}>{line}</p>)}
        {keepsake.closing&&<p>{keepsake.closing}</p>}
        {keepsake.photo&&<div className="op-print" style={{backgroundImage:"url(data:image/jpeg;base64,"+keepsake.photo+")"}}/>}
        {keepsake.dedication?.map((line,i)=><p key={i}>{line}</p>)}
        <button type="button" onClick={()=>setKeepsake(null)}>Close</button>
      </article>}
    </div>
  </dialog>;
}
