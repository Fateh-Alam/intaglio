"use client";

import { titles } from "../../ui/Interface";
import type { AppCommand } from "../../types/editor";
import { useShell, type LeftTab } from "./useShell";
import { useSwitchRightMode } from "./useSwitchRightMode";
import { useCrop } from "../crop/useCrop";

/** View commands for the ⌘K palette; they mirror the shell's keyboard shortcuts. */
export function useShellCommands(choose: (mode: "tactile" | "classic") => void, studio?: { open: () => void; intro?: () => void; guide: () => void }): AppCommand[] {
  const shell = useShell();
  const switchMode = useSwitchRightMode();
  const crop = useCrop();
  const openLeft = (tab: LeftTab) => () => {
    shell.setPanelsHidden(false);
    shell.setPreview(null);
    shell.setLeftTab(tab);
    shell.setLeftOpen(true);
  };
  return [
    { id: "interface-tactile", title: "Switch to " + titles.tactile, section: "Interface", keywords: ["play", "tactile", "personality", "appearance"], run: () => choose("tactile") },
    { id: "interface-classic", title: "Switch to " + titles.classic, section: "Interface", keywords: ["focus", "classic", "appearance"], run: () => choose("classic") },
    ...(studio ? [
      { id: "open-studio", title: "Open Creative Studio", section: "Looks", run: studio.open },
      ...(studio.intro ? [{ id: "studio-intro", title: "Replay First Light", section: "Help", run: studio.intro }] : []),
      { id: "studio-guide", title: "Creative Studio Tutorials", section: "Help", run: studio.guide },
    ] : []),
    { id: "view-crop", title: crop.draft ? "Apply Crop" : "Crop & Straighten", section: "Develop", shortcut: "R", keywords: ["horizon", "aspect", "frame"], run: () => { if (crop.draft) crop.apply(); else crop.open(); } },
    { id: "view-before", title: "Show Before", section: "View", shortcut: "\\", keywords: ["compare", "original"], run: () => shell.setCompare(shell.compare === "before" ? "off" : "before") },
    { id: "view-split", title: "Before / After Split", section: "View", shortcut: "Y", keywords: ["compare", "wipe"], run: () => shell.setCompare(shell.compare === "split" ? "off" : "split") },
    { id: "view-peaking", title: shell.focusPeaking ? "Hide Focus Peaking" : "Show Focus Peaking", section: "View", shortcut: "P", keywords: ["sharp", "edges", "detail", "focus"], run: () => shell.setFocusPeaking(!shell.focusPeaking) },
    { id: "view-clipping", title: shell.showClipping ? "Hide Clipping" : "Show Clipping", section: "View", shortcut: "J", keywords: ["highlights", "shadows", "blown"], run: () => shell.setShowClipping(!shell.showClipping) },
    { id: "view-histogram", title: shell.histogramVisible ? "Hide Histogram" : "Show Histogram", section: "View", shortcut: "H", keywords: ["histogram", "tones", "exposure", "scope", "rgb"], run: () => shell.setHistogramVisible(!shell.histogramVisible) },
    {
      id: "view-histogram-detach",
      title: shell.histogramVisible && shell.histogramDetached ? "Dock Histogram" : "Detach Histogram",
      section: "View",
      shortcut: "Shift+H",
      keywords: ["histogram", "float", "window", "move", "undock", "detach", "dock"],
      run: () => {
        if (!shell.histogramVisible) {
          shell.setHistogramVisible(true);
          shell.setHistogramDetached(true);
        } else {
          shell.setHistogramDetached(!shell.histogramDetached);
        }
      },
    },
    ...(shell.histogramVisible && shell.histogramDetached && shell.histogramPosition !== null
      ? [{
          id: "view-histogram-reset-position",
          title: "Reset Histogram Position",
          section: "View",
          keywords: ["histogram", "move", "float", "default", "reset"],
          run: () => shell.setHistogramPosition(null),
        }]
      : []),
    { id: "view-panels", title: shell.panelsHidden ? "Show Panels" : "Hide Panels", section: "View", shortcut: "Shift+F", keywords: ["focus", "fullscreen"], run: () => shell.setPanelsHidden(!shell.panelsHidden) },
    { id: "view-surround-black", title: "Background: Black", section: "View", keywords: ["surround"], run: () => shell.setSurround("black") },
    { id: "view-surround-dark", title: "Background: Dark Grey", section: "View", keywords: ["surround"], run: () => shell.setSurround("dark") },
    { id: "view-surround-medium", title: "Background: Medium Grey", section: "View", keywords: ["surround"], run: () => shell.setSurround("medium") },
    { id: "panel-edit", title: "Edit Whole Photo", section: "Develop", shortcut: "E", keywords: ["basic", "tone", "curve", "mixer", "grading"], run: () => switchMode("develop") },
    { id: "panel-masks", title: "Masks", section: "Local Adjustments", shortcut: "M", keywords: ["brush", "gradient", "radial", "local"], run: () => switchMode("masks") },
    { id: "panel-text", title: "Text & Watermark", section: "Output", shortcut: "T", keywords: ["title", "caption", "watermark", "sticker", "poster", "director", "subtitle", "SRT", "Firebird", "Noice", "typeface", "font"], run: () => switchMode("text") },
    { id: "panel-looks", title: "Browse Looks", section: "Looks", shortcut: "L", keywords: ["film", "preset", "recipe", "profile"], run: openLeft("looks") },
    { id: "panel-grade", title: "Grade", section: "Develop", keywords: ["nodes", "scopes", "LUT"], run: () => switchMode("grade") },
    ...([["time","Time Brush",["After Hours","Darkroom","Time Machine","paint","history"]],
      ["blind","Blind Date",["After Hours","compare films"]],["press","Recipe Press",["After Hours","artwork","box","publish"]],
      ["zine","Pocket Zine",["After Hours","fold","print","book"]],["shelf","Community Recipe Shelf",["After Hours","remix","download"]]] as const)
      .map(([tab,title,tags])=>({id:"after-"+tab,title,section:"Looks",keywords:[...tags],run:()=>{shell.setPreview(null);shell.setAfter(tab)}})),
    { id: "contact-sheet", title: "Contact Sheet…", section: "Looks", keywords: ["compare", "film", "recipe", "vault"], run: () => shell.setContactSheetOpen(true) },
    { id: "export-video", title: "Export Video…", section: "Output", keywords: ["MP4", "loop", "animation"], run: () => shell.setVideoExportOpen(true) },
    { id: "panel-effects", title: "Browse Effects", section: "Looks", keywords: ["creative", "special effects", "studio looks"], run: shell.openEffects },
    { id: "panel-history", title: "History", section: "Workflow", keywords: ["undo", "steps"], run: openLeft("history") },
    { id: "panel-versions", title: "Versions & Snapshots", section: "Workflow", keywords: ["virtual copy", "snapshot", "compare"], run: openLeft("versions") },
    { id: "panel-info", title: "Photo info", section: "Workflow", keywords: ["metadata", "keywords"], run: openLeft("info") },
  ];
}
