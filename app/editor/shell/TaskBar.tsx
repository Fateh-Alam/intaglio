"use client";

import React from "react";
import { IconChevronUp, IconFocus2 } from "@tabler/icons-react";
import { Popover } from "../../ui/Popover";
import { useCrop } from "../crop/useCrop";
import { useSwitchRightMode } from "./useSwitchRightMode";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "./useShell";

const tasks = {
  develop: ["Edit", <g key="light"><path d="M3 6h18M3 12h18M3 18h18"/><circle cx="9" cy="6" r="2.4"/><circle cx="16" cy="12" r="2.4"/><circle cx="7" cy="18" r="2.4"/></g>],
  looks: ["Looks", <g key="looks"><path d="M5 16 2 6l10-3 1 3"/><rect x="7" y="7" width="14" height="14" rx="3"/><path className="sg-pigment" d="m8 16 4-4 3 3 3-2 2 2v3q0 2-2 2h-7q-3 0-3-2Z"/></g>],
  masks: ["Masks", <g key="masks"><path d="M9 3C3 5 1 12 5 18s16 4 16-5S15 1 9 3Z"/><path className="sg-hatch" d="m11 3-7 9m12-8L5 18M20 7 9 21m12-9-7 9"/></g>],
  crop: ["Crop", <path key="crop" d="M6 2v13q0 3 3 3h13M2 6h13q3 0 3 3v13m-8-8 4-4"/>],
  effects: ["Effects", <g key="effects"><path className="sg-pigment" d="M10 3c1 7 2 8 9 10-7 1-8 2-9 10-2-8-3-9-9-10 6-2 7-3 9-10Z"/><path d="M19 2v5m-2.5-2.5h5"/></g>],
  text: ["Text", <g key="text"><path d="M4 8V5h16v3M12 5v14"/><path className="sg-hatch" d="M8 19h8"/></g>],
  grade: ["Grade", <g key="grade"><circle cx="8.5" cy="14" r="6.5"/><circle cx="15.5" cy="10" r="6.5" className="sg-pigment"/></g>],
} as const;

const shortcuts: Partial<Record<keyof typeof tasks, string>> = { develop: "E", masks: "M", crop: "R", text: "T" };

// Focus only. Moving across Crop must never start or apply a crop.
function navigate(event: React.KeyboardEvent<HTMLElement>) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  const keys = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(".sg-task, .sg-view-toggle"))
    .filter(button => button.getClientRects().length > 0);
  const index = keys.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  const target = event.key === "Home" ? 0 : event.key === "End" ? keys.length - 1
    : (index + (event.key === "ArrowLeft" ? -1 : 1) + keys.length) % keys.length;
  event.preventDefault();
  event.stopPropagation();
  keys[target].focus({ preventScroll: true });
}

export function TaskBar({onStudio}: {onStudio?: () => void}) {
  const shell = useShell();
  const { setPhotoTool, photoSessions } = useEditorState();
  const change = useSwitchRightMode();
  const crop = useCrop();
  const active = crop.draft ? "crop" : shell.leftOpen ? shell.leftTab : shell.rightMode;
  const choose = (id: keyof typeof tasks) => {
    if (crop.draft) return;
    shell.setPreview(null);
    shell.setPicking(null);
    shell.setViewToolsOpen(false);
    if (id === "looks" || id === "effects") {
      shell.setLeftTab(id);
      shell.setLeftOpen(true);
    } else {
      shell.setLeftOpen(false);
      if (id === "crop") crop.open();
      else change(id);
    }
  };
  const compactTask = active === "text" || active === "grade" || active === "effects" ? tasks[active][0] : null;
  const secondary =
    active === "history" ? "History" : active === "versions" ? "Versions" : active === "info" ? "Info" : active === "studio" ? "Studio" : null;

  return <nav className="sg-tasks" aria-label="Workspace tools" onKeyDown={navigate}>
    {crop.draft ? (
      <div className="sg-crop-actions">
        <button type="button" onClick={crop.close}>Cancel</button>
        <button type="button" onClick={crop.apply}>Apply crop</button>
      </div>
    ) : <>
      {(Object.keys(tasks) as (keyof typeof tasks)[]).map(id => (
        <button className="sg-task ui-focus" data-task={id} key={id} type="button"
          aria-pressed={active === id} aria-keyshortcuts={shortcuts[id]} onClick={() => choose(id)}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{tasks[id][1]}</svg>
          <span>{tasks[id][0]}</span>
        </button>
      ))}
      <Popover width={174} side="top" align="end" trigger={({open,toggle}) =>
        <button type="button" className="sg-task sg-extra ui-focus" aria-label="More tools" onClick={toggle}
          aria-haspopup="menu" aria-expanded={open} data-selected={secondary || undefined} data-compact={compactTask || undefined}>
          <IconChevronUp size={19}/><span className="sg-tools-wide">{secondary || "Tools"}</span><span className="sg-tools-compact">{compactTask || secondary || "Tools"}</span>
        </button>}>
        {close => <>
          {(["effects","text","grade"] as const).map(id => <button role="menuitem" className="sg-option sg-extra-task" key={id}
            onClick={() => { choose(id); close(); }}>{tasks[id][0]}</button>)}
          <button role="menuitem" className="sg-option" onClick={() => {
            shell.setPreview(null);
            shell.setPicking(null);
            shell.setViewToolsOpen(false);
            close();
            setPhotoTool(photoSessions.last);
          }}>Photo tools</button>
          {(["history","versions","info"] as const).map(id => <button role="menuitem" className="sg-option" key={id}
            onClick={() => { shell.setPreview(null); shell.setLeftTab(id); shell.setLeftOpen(true); close(); }}>
            {{history:"History",versions:"Versions",info:"Photo info"}[id]}</button>)}
          {onStudio && <button role="menuitem" className="sg-option" onClick={() => {onStudio(); close();}}>Studio</button>}
        </>}
      </Popover>
      <button id="sg-view-toggle" type="button" aria-label="View controls" aria-expanded={shell.viewToolsOpen}
        className="sg-view-toggle ui-focus" aria-controls="sg-view" onClick={() => shell.setViewToolsOpen(!shell.viewToolsOpen)}>
        <IconFocus2 size={19} /><span>View</span>
      </button>
    </>}
  </nav>;
}
