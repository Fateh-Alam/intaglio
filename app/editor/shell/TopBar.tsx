"use client";

import React from "react";
import { SilvergrainMark, SilvergrainWordmark } from "../../components/brand/SilvergrainMark";
import {
  IconBook2, IconArrowBackUp, IconArrowForwardUp, IconChartHistogram, IconChevronDown, IconCommand, IconDownload,
  IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand,
} from "@tabler/icons-react";
import { useEditorState } from "../hooks/useEditorState";
import { SamplePicker } from "../../components/SamplePhotos";
import { FORMAT } from "../../lib/brand";
import { Button, IconButton } from "../../ui/Controls";
import { MenuItem, Popover } from "../../ui/Popover";
import { useShell } from "./useShell";
import { InterfaceMenu } from "../../ui/Interface";

function MenuAction({ label, shortcut, onSelect, children, disabled }: { label: string; disabled?: boolean; shortcut?: string; onSelect?: () => void; children?: React.ReactNode }) {
  const className = "ui-focus flex h-8 w-full cursor-pointer items-center justify-between rounded-[8px] px-2.5 text-left text-[12px] text-[var(--ui-text-2)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ui-text)]";
  const body = (
    <>
      <span>{label}</span>
      {shortcut && <span className="text-[11px] text-[var(--ui-text-3)]">{shortcut}</span>}
      {children}
    </>
  );
  return onSelect ? <button type="button" role="menuitem" disabled={disabled} onClick={onSelect} className={className + " disabled:opacity-40"}>{body}</button> : <label role="menuitem" className={className}>{body}</label>;
}

const Separator = () => <div className="my-1 h-px bg-white/[0.07]" />;

export function TopBar({ onOpenStudio, onGuide, onSettings }: { onOpenStudio?: () => void; onGuide: () => void; onSettings: () => void }) {
  const {
    draftStatus, imageName, history, historyIndex, handleUndo, handleRedo, openImagePicker, openProjectPicker, openRecipePicker, handleSaveProjectSession,
    setIsPresetModalOpen, setIsBatchExportOpen, setIsProofSheetOpen, setIsExportModalOpen,
    handleCopySettings, handlePasteSettings, clipboard, setIsCommandBarOpen,
  } = useEditorState();
  const shell = useShell();
  const edited = historyIndex > 0;
  const [samplesOpen, setSamplesOpen] = React.useState(false);
  const fileTrigger = React.useRef<HTMLButtonElement>(null);

  function closeSamples(opened = false) {
    setSamplesOpen(false);
    if (opened) {
      // The ordinary photo import has already committed a fresh document.
      shell.setLeftOpen(false);
      shell.setLeftTab("looks");
      shell.setRightMode("develop");
      shell.setViewToolsOpen(false);
      shell.setFocusEffectsSearch(false);
    }
    requestAnimationFrame(() => fileTrigger.current?.focus({ preventScroll: true }));
  }

  return <>
    <header className="sg-top relative z-50 flex h-12 shrink-0 items-center gap-2 border-b border-[var(--ui-line)] bg-[var(--ui-chrome)] px-2.5">
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <div className="sg-logo hidden items-center gap-2 px-1.5 text-[var(--ui-text)] min-[360px]:flex">
          <SilvergrainMark size={27} title="Silvergrain" />
          <span aria-hidden="true" className="hidden xl:block"><SilvergrainWordmark /></span>
        </div>
        {onOpenStudio && <button type="button" onClick={onOpenStudio} data-key="studio" className="ui-focus rounded-[8px] px-2.5 py-2 text-[12.5px] text-[var(--ui-text-2)] hover:bg-white/[0.06] hover:text-[var(--ui-text)]">Studio</button>}
        <Popover
          side="bottom"
          align="start"
          width={248}
          trigger={({ open, toggle }) => (
            <button
              type="button"
              ref={fileTrigger}
              data-key="file"
              onClick={toggle}
              aria-expanded={open}
              className={`ui-focus flex h-8 items-center gap-1 rounded-[8px] px-2.5 text-[12.5px] font-medium transition-colors ${open ? "bg-white/[0.08] text-[var(--ui-text)]" : "text-[var(--ui-text-2)] hover:bg-white/[0.06] hover:text-[var(--ui-text)]"}`}
            >
              File <IconChevronDown size={13} stroke={2} className="opacity-60" />
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="sg-find">
                <MenuAction label="Silvergrain guide" onSelect={() => { onGuide(); close(); }} />
                <MenuAction label="Search commands" onSelect={() => { setIsCommandBarOpen(true); close(); }} />
                <MenuAction label={shell.leftOpen ? "Hide editor library" : "Show editor library"}
                  onSelect={() => { shell.setLeftOpen(!shell.leftOpen); close(); }} />
                <MenuAction label={shell.histogramVisible ? "Hide histogram" : "Show histogram"}
                  onSelect={() => { shell.setHistogramVisible(!shell.histogramVisible); close(); }} />
                <Separator />
              </div>
              <MenuAction label="Open photo…" shortcut="⌘O" onSelect={() => { openImagePicker(); close(); }} />
              <MenuAction label="Browse sample photos…" disabled={draftStatus !== "Saved on this device"}
                onSelect={() => { close(); setSamplesOpen(true); }} />
              <MenuAction label="Open project…" shortcut="⇧⌘O" onSelect={() => { openProjectPicker(); close(); }} />
              <MenuAction label="Save as Project…" shortcut="⌘S" onSelect={() => { void handleSaveProjectSession(); close(); }} />
              <Separator />
              <MenuAction label={`Save look as .${FORMAT.recipeExtension}…`} onSelect={() => { setIsPresetModalOpen(true); close(); }} />
              <MenuAction label={`Apply .${FORMAT.recipeExtension} look…`} onSelect={() => { openRecipePicker(); close(); }} />
              <MenuAction label="Copy edit settings" onSelect={() => { handleCopySettings(); close(); }} />
              {clipboard && <MenuAction label="Paste edit settings" onSelect={() => { handlePasteSettings(); close(); }} />}
              <Separator />
              <MenuAction label="Settings…" shortcut="⌘," onSelect={() => { close(); onSettings(); }} />
              <MenuAction label="After Hours…" onSelect={() => { shell.setPreview(null); shell.setAfter("time"); close(); }} />
              <MenuAction label="Contact Sheet…" onSelect={() => { shell.setContactSheetOpen(true); close(); }} />
              <MenuAction label="Proof sheet…" onSelect={() => { setIsProofSheetOpen(true); close(); }} />
              <MenuAction label="Batch export…" onSelect={() => { setIsBatchExportOpen(true); close(); }} />
              <MenuAction label="Export…" shortcut="⌘E" onSelect={() => { setIsExportModalOpen(true); close(); }} />
              <MenuAction label="Export video…" onSelect={() => { shell.setVideoExportOpen(true); close(); }} />
            </>
          )}
        </Popover>
        <IconButton
          label={shell.leftOpen ? "Hide editor library" : "Show editor library"}
          className="sg-library"
          shortcut="L"
          active={shell.leftOpen}
          onClick={() => shell.setLeftOpen(!shell.leftOpen)}
        >
          {shell.leftOpen ? <IconLayoutSidebarLeftCollapse size={17} stroke={1.6} /> : <IconLayoutSidebarLeftExpand size={17} stroke={1.6} />}
        </IconButton>
        <Popover
          side="bottom"
          align="start"
          width={220}
          trigger={({ open, toggle }) => (
            <IconButton
              className="sg-histogram-key"
              label="Histogram"
              active={open || shell.histogramVisible}
              aria-pressed={undefined}
              aria-expanded={open}
              aria-haspopup="menu"
              onClick={toggle}
            >
              <IconChartHistogram size={17} stroke={1.6} />
            </IconButton>
          )}
        >
          {(close) => (
            <>
              <MenuItem
                selected={shell.histogramVisible && !shell.histogramDetached}
                hint="Edit panel"
                onSelect={() => {
                  shell.setHistogramVisible(true);
                  shell.setHistogramDetached(false);
                  close();
                }}
              >
                Docked histogram
              </MenuItem>
              <MenuItem
                selected={shell.histogramVisible && shell.histogramDetached}
                hint="⇧H"
                onSelect={() => {
                  shell.setHistogramVisible(true);
                  shell.setHistogramDetached(true);
                  close();
                }}
              >
                Floating histogram
              </MenuItem>
              <MenuItem
                selected={!shell.histogramVisible}
                hint="H"
                onSelect={() => {
                  shell.setHistogramVisible(false);
                  close();
                }}
              >
                Hide histogram
              </MenuItem>
              {shell.histogramVisible && shell.histogramDetached && shell.histogramPosition !== null && (
                <>
                  <Separator />
                  <MenuAction
                    label="Reset position"
                    onSelect={() => {
                      shell.setHistogramPosition(null);
                      close();
                    }}
                  />
                </>
              )}
            </>
          )}
        </Popover>
        <span role="status" title={draftStatus} className={draftStatus.startsWith("Local save failed") ? "text-xs text-amber-300" : "sr-only lg:not-sr-only lg:min-w-0 lg:truncate lg:text-xs lg:text-[var(--ui-text-3)]"}>{draftStatus}</span>
      </div>

      <div className="sg-file sr-only min-w-0 max-w-[40%] items-center gap-2 text-[12.5px] sm:not-sr-only sm:flex">
        <span className="truncate font-medium text-[var(--ui-text)]">{imageName}</span>
        {edited && <span className="shrink-0 rounded-full bg-white/[0.07] px-2 py-0.5 text-[10.5px] text-[var(--ui-text-2)]">Edited</span>}
      </div>

      <div className="flex flex-1 items-center justify-end gap-1">
        <IconButton label="Undo" shortcut="⌘Z" onClick={handleUndo} disabled={historyIndex === 0}>
          <IconArrowBackUp size={17} stroke={1.6} />
        </IconButton>
        <IconButton label="Redo" shortcut="⇧⌘Z" onClick={handleRedo} disabled={historyIndex >= history.length - 1}>
          <IconArrowForwardUp size={17} stroke={1.6} />
        </IconButton>
        <IconButton className="sg-guide-trigger" label="Silvergrain guide" onClick={onGuide}>
          <IconBook2 size={16} stroke={1.75} />
        </IconButton>
        <InterfaceMenu />
        <IconButton className="sg-command" label="Search commands" shortcut="⌘K" onClick={() => setIsCommandBarOpen(true)}>
          <IconCommand size={16} stroke={1.6} />
        </IconButton>
        <span className="mx-1 h-5 w-px bg-white/10" aria-hidden />
        <Button aria-label="Export" variant="primary" icon={<IconDownload size={15} stroke={2} />} onClick={() => setIsExportModalOpen(true)}>
          <span className="sg-export-label">Export</span>
        </Button>
      </div>
    </header>
    {samplesOpen && <SamplePicker close={closeSamples} />}
  </>;
}
