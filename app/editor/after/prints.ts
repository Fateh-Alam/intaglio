import {useEffect, useMemo, useState} from "react";
import { DEFAULT_TEXT_OVERLAY } from "../../components/CinematicTextOverlay";
import { DEFAULT_SETTINGS, DEFAULT_WATERMARK } from "../pageTypes";
import { createDefaultGradeGraph } from "../../lib/gradeGraph";
import { DEFAULT_RAW_DEVELOP_STATE } from "../../types/document";
import { proofIssue, renderProofs, type ProofSource } from "../components/proofRenderer";
import { useEditorState } from "../hooks/useEditorState";
import type { EditorSettings } from "../../types/editor";

export function usePhoto():ProofSource {
  const { imageSrc,rawSource,rawDevelop,rawProgress,settings,gradeGraph,textOverlay,watermark }=useEditorState();
  return useMemo(()=>({ imageSrc,rawSource,rawDevelop,rawProgress,settings,gradeGraph,textOverlay,watermark }),
    [imageSrc,rawSource,rawDevelop,rawProgress,settings,gradeGraph,textOverlay,watermark]);
}
export const publicPhoto: ProofSource = {
  imageSrc:"/demo.jpg",rawSource:null,rawDevelop:DEFAULT_RAW_DEVELOP_STATE,rawProgress:null,settings:DEFAULT_SETTINGS,
  gradeGraph:createDefaultGradeGraph(),textOverlay:DEFAULT_TEXT_OVERLAY,watermark:DEFAULT_WATERMARK
};

// Scope previews and their lifetime to a specific treatment and source.
export function usePrints(source: ProofSource, frames:EditorSettings[], edge=1024) {
  const request=useMemo(()=>({source,key:"looks" as const,issue:proofIssue(source,"looks"),edge,
    candidates:frames.map((settings,index)=>({settings,current:index===0}))}),[source,frames,edge]);
  const [state,setState]=useState<{ request: typeof request; images: HTMLImageElement[]; failed?:boolean }>();
  useEffect(()=>{
    if(!frames.length || request.issue)return;
    let active=true;
    const fail=()=>{if(active)setState({request,images:[],failed:true})};
    const dispose=renderProofs(request,(i,url)=>{
      const img=new Image();
      img.src=url;
      img.decode().then(()=>{
        if(active)setState(prev=>{
          if(prev?.request===request && prev.failed)return prev;
          const images=prev?.request===request ? prev.images.slice() : [];
          images[i]=img;
          return {request,images};
        });
      }).catch(fail);
    },fail);
    return ()=>{active=false;dispose?.()};
  },[frames,request]);
  const images=state?.request===request?state.images:[];
  const count=images.filter(Boolean).length;
  const error=request.issue ?? (state?.request===request && state.failed?"Couldn’t render this print. Try a smaller photograph or reload the editor.":null);
  return {images,count,ready:count===frames.length && !error,error};
}
