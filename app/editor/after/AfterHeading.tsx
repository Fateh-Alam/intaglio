"use client";
import { useRef } from "react";
import { playEditorSound } from "../../ui/feedback";

export function AfterHeading({name}:{name:string}) {
  const button=useRef<HTMLButtonElement>(null);
  return <div className="ah-title">
    <h2>{name}</h2>
    <button type="button" className="ah-token" ref={button} aria-label="Noice" title="Noice" data-shape={name}
      onClick={()=>{
        playEditorSound("save");
        if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
          button.current?.animate([{rotate:"0deg"},{rotate:"-14deg",scale:"1.22",offset:.26},{rotate:"360deg"}],{duration:545,easing:"ease-in-out"});
        }
        button.current?.querySelector("b")?.animate([{opacity:1},{opacity:1,offset:.75},{opacity:0}],1150);
      }}>
      <svg viewBox="0 0 52 54" aria-hidden>
        <path d="M15 29 Q23 41 33 30M18 18v4m12-4v5" stroke="currentColor" fill="none" strokeWidth="3.5" strokeLinecap="round"/>
        <path d="M39 4q0 9-8 10 8 0 8 9 1-8 9-9-9-1-9-10" fill="#fff"/>
      </svg><b aria-hidden>Noice.</b>
    </button>
  </div>
}
