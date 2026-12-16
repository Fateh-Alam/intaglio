"use client";
import { useEffect, useState, useContext } from "react";
import { FeedbackContext } from "../../ui/Interface";
import { createPortal } from "react-dom";
import "./celebration.css";
import { isDesktopApp } from "../../lib/platform";

export function Celebration() {
  const tactile = !!useContext(FeedbackContext);
  const [print,setPrint]=useState<{url:string;name:string}>();
  useEffect(()=>{
    const saved=(event:Event)=>{
      const {blob,name}=(event as CustomEvent<{blob:Blob;name:string}>).detail;
      setPrint({url:URL.createObjectURL(blob),name});
    };
    window.addEventListener("silvergrain:print",saved);
    return ()=>window.removeEventListener("silvergrain:print",saved);
  },[]);
  useEffect(()=>{
    if(!print)return;
    const end=window.setTimeout(()=>setPrint(undefined),2850);
    return ()=>{clearTimeout(end);URL.revokeObjectURL(print.url)};
  },[print]);
  if(!print)return null;
  return createPortal(<div key={print.url} role="status" className="sg-fresh-print" data-play={tactile}>
    {tactile && <>
      {Array.from({length:17},(_,i)=><i key={i} style={{rotate:(i*137)+"deg",animationDelay:i%3*40+"ms"}}/>)}
      <span style={{backgroundImage:"url("+print.url+")"}}/>
    </>}
    <strong>{isDesktopApp()?"Saved":"Download started"}</strong><small>{print.name}</small>
  </div>,document.querySelector(".ah-dialog[open]") ?? document.body);
}
