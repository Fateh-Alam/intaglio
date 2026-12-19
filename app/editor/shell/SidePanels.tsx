"use client";

import React from "react";
import { ProGradingPanel } from "../components/ProGradingPanel";
import { TitlesPanel } from "../text/TitlesPanel";
import { IconAdjustmentsHorizontal, IconBrush, IconTimeline, IconTypography, IconX } from "@tabler/icons-react";
import { DevelopPanel, type DevelopFocusProps } from "../develop/DevelopPanel";
import { MasksPanel } from "../masks/MasksPanel";
import { FeedbackContext } from "../../ui/Interface";
import { Segmented, IconButton } from "../../ui/Controls";
import { useShell, type LeftTab, type RightMode } from "./useShell";
import { LooksTab } from "./LooksTab";
import { EffectsTab, type PhotoDestination } from "./EffectsTab";
import { useSwitchRightMode } from "./useSwitchRightMode";
import { HistoryTab } from "./HistoryTab";
import { VersionsTab } from "./VersionsTab";
import { InfoTab } from "./InfoTab";
import { CropControls } from "../crop/CropControls";
import { useCrop } from "../crop/useCrop";

const LEFT_TABS: ReadonlyArray<{ id: LeftTab; label: string }> = [
  { id: "looks", label: "Looks" },
  { id: "effects", label: "Effects" },
  { id: "history", label: "History" },
  { id: "versions", label: "Versions" },
  { id: "info", label: "Info" },
];

export function LeftPanel({ studio, onPhotoDestination }: { studio: React.ReactNode; onPhotoDestination: (target: PhotoDestination) => void }) {
  const shell = useShell();
  const tactile = React.useContext(FeedbackContext);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 px-3 pb-2 pt-1.5">
        {tactile ? <h2 className="sg-heading flex-1">{LEFT_TABS.find(t => t.id === shell.leftTab)?.label ?? "Studio"}</h2> : shell.leftTab === "studio" ? <div className="flex flex-1 items-center justify-between gap-2 pl-1">
          <span className="text-[13px] font-semibold">Creative Studio</span>
          <button type="button" className="ui-focus rounded px-2 py-1 text-xs text-[var(--ui-text-2)] hover:bg-white/10" onClick={() => shell.setLeftTab("effects")}>Effects</button>
        </div> : <Segmented appearance="tabs" label="Editor library tabs" className="sg-panel-tabs flex-1 [&>button]:basis-auto [&>button]:px-1"
          value={shell.leftTab} onChange={(tab) => { shell.setPreview(null); shell.setLeftTab(tab); }} options={LEFT_TABS} />}
        <IconButton label="Close panel" shortcut="L" size="sm" onClick={() => { shell.setPreview(null); shell.setLeftOpen(false); }}>
          <IconX size={14} />
        </IconButton>
      </div>
      <div className="min-h-0 flex-1">
        {shell.leftTab === "studio" && studio}
        {shell.leftTab === "looks" && <LooksTab />}
        {shell.leftTab === "effects" && <EffectsTab onPhotoDestination={onPhotoDestination} />}
        {shell.leftTab === "history" && <HistoryTab />}
        {shell.leftTab === "versions" && <VersionsTab />}
        {shell.leftTab === "info" && <InfoTab />}
      </div>
    </div>
  );
}

const RIGHT_MODES: ReadonlyArray<{ id: RightMode; label: React.ReactNode; hint: string }> = [
  { id: "develop", label: <><IconAdjustmentsHorizontal size={14} stroke={1.75} /> Edit</>, hint: "Adjust the whole photo (E)" },
  { id: "masks", label: <><IconBrush size={14} stroke={1.75} /> Masks</>, hint: "Adjust selected areas (M)" },
  { id: "text", label: <><IconTypography size={14} stroke={1.75} /> Text</>, hint: "Titles, captions and watermark (T)" },
  { id: "grade", label: <><IconTimeline size={14} stroke={1.75} /> Grade</>, hint: "Change edit order, check tones, and save color looks" },
];

/** Tool tabs, then that tool's controls. Grade is an opt-in mode beside Edit, Masks and Text. */
export function RightPanel(focus: DevelopFocusProps = {}) {
  const shell = useShell();
  const changeMode = useSwitchRightMode();
  const crop = useCrop();
  if (crop.draft) return <div className="flex h-full flex-col"><CropControls /></div>;
  return (
    <div className="flex h-full flex-col">
      <div className="sg-tools px-3 pt-1.5">
        <Segmented appearance="tabs" label="Editor tools" className="sg-panel-tabs w-full" value={shell.rightMode} onChange={changeMode} options={RIGHT_MODES} />

      </div>
      <div className="min-h-0 flex-1">
        {shell.rightMode === "develop" && <DevelopPanel {...focus} />}
        {shell.rightMode === "masks" && <MasksPanel />}
        {shell.rightMode === "text" && <TitlesPanel />}
        {shell.rightMode === "grade" && <ProGradingPanel />}
      </div>
    </div>
  );
}
