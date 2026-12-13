"use client";

import { useContext } from "react";
import { FeedbackContext } from "../../ui/Interface";
import { useEditorState } from "../hooks/useEditorState";
import { useShell, type RightMode } from "./useShell";

/** Edit adjusts the whole photo. Masks restores the last selection. */
export function useSwitchRightMode() {
  const shell = useShell();
  const tactile = useContext(FeedbackContext);
  const { setActivePlateId, settings, activePlateId } = useEditorState();
  return (mode: RightMode) => {
    shell.setPicking(null);
    if (tactile) { shell.setLeftOpen(false); shell.setPreview(null); }
    if (mode === "develop" || mode === "grade") setActivePlateId("base");
    if (mode === "masks" && !settings.adjustmentLayers.some((plate) => plate.id === activePlateId)) {
      const previous = settings.adjustmentLayers.find((plate) => plate.maskIds.some((id) => id === shell.selectedComponentId));
      const next = previous ?? settings.adjustmentLayers.at(-1);
      setActivePlateId(next?.id ?? "base");
      if (!previous) shell.setSelectedComponentId(next?.maskIds[0] ?? null);
    }
    shell.setRightMode(mode);
  };
}
