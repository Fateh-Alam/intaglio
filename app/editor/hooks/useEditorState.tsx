import { readPreference, writePreference } from "../../ui/storage";
import { applyEdition, readBox, type RecipeBox } from "../../lib/editions";
import { useProjectLaunch } from "./useProjectLaunch";
import { celebrate } from "../after/saveArtwork";
import { playEditorSound } from "../../ui/feedback";
import { removeTitleLayer, resolveTitles } from "../text/titleModel";
import { loadExportDefaults, standardExport, type ExportDefaults } from "../../ui/exportDefaults";
import { makeExposureAsset, prepareExposure } from "../studio/exposureAsset";
import { normalizeExposure } from "../studio/model";
import { VirtualCopy, ExportFormat, ExportRecipeId, ExportSafetyWarning, createHistoryState, ExportRecipe, EXPORT_RECIPES, PERFORMANCE_MODES, COMPOSITION_GUIDES, isPerformanceMode, isExportFormat, isExportRecipeId, ImageFileInfo } from "../pageTypes";
import { capturePhotoTools, emptySessions, restorePhotoTools } from "../../lib/photoSessions";
import { tools as photoTools, type Tool as PhotoTool } from "../../lib/photoTools";
import type { EditorSettings, EditorSettingKey, EditorSettingValue, CompositionGuide, HistogramData, ImageBounds, PerformanceMode, SerializableEditorSettings, WatermarkSettings, AssetMetadataSettings, AppCommand, GridOverlayMode } from "../../types/editor";


import React, { createContext, useContext, useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from "react";
import { DEFAULT_TEXT_OVERLAY, TextOverlaySettings } from "../../components/CinematicTextOverlay";
import { applyRecipe } from "../../lib/recipeEngine";
import { PRESETS } from "../../lib/presets";
import { ARCHIVE_FILE_ACCEPT, FORMAT, RECIPE_FILE_ACCEPT, STORAGE_KEYS, isArchiveFilename, isRecipeFilename } from "../../lib/brand";
import * as THREE from "three";
import { createLut3DTexture, parseCubeData, parseCubeLUT, serializeCubeLUT, type CubeLutData } from "../../utils/lutParser";
import { generatePaletteMatchLut } from "../../utils/colorTransfer";
import { TUTORIAL_CONTENT, getSeenTutorials, markTutorialSeen } from "../../utils/tutorialContent";
import { ExportEngine } from "../render/ExportEngine";
import { dimensionsFromRenderInput } from "../render/RenderPass";
import type { NativeSnapshotProvider } from "../render/nativeViewport";
import { loadExportSource, markPhotoTexture, type LinearSourceBuffer } from "../render/sourceTexture";
import { DEFAULT_RAW_DEVELOP_STATE, type AssetReference, type GradeGraph, type IntaglioDocumentV2, type RawDevelopState, type RuntimeAssetStore } from "../../types/document";
import { createRuntimeAssetStore, createIntaglioDocument } from "../../lib/intaglioDocument";
import { createIntaglioContainer, openIntaglioContainer, triggerContainerDownload } from "../../lib/intaglioContainer";
import { sha256Hex } from "../../lib/crypto";
import { compileGradeGraph } from "../render/compileGradeGraph";
import { createDefaultGradeGraph } from "../../lib/gradeGraph";
import { cropSize } from "../../lib/cropGeometry";
import { decodeRawFile, isRawFile, STILL_FILE_ACCEPT } from "../../lib/rawDecoder";

// We need to import all types and constants from page.tsx or extract them.
// For now, we will just export them from page.tsx and import them here.
import {
  DEFAULT_SETTINGS,
  DEFAULT_ASSET_METADATA,
  DEFAULT_WATERMARK,
  createLocalId,
  cloneJson,
  serializeEditorSettings,
  hydrateEditorSettings,
  getImageFileInfo,
  hydrateAssetMetadata,
  hydrateWatermark,
  toFileStem,
  createTimestampSlug,
  collectSettingDiffs,
  ARCHIVE_FILE_EXTENSION
} from "../pageTypes"; // We'll extract types to pageTypes.ts


import { HistoryState } from "../../components/HistoryPanel";
import { decoderInput } from "../../lib/decoderInput";
import { askConfirm, isDesktopApp, pickDesktopFile, saveFile, showError } from "../../lib/platform";

import { discardDraft, listDrafts, readDraft, saveDraft, type DraftKey, type DraftSummary } from "../../lib/editDrafts";

const MAX_HISTORY_ENTRIES = 500;

type OverlaySnapshot = NonNullable<HistoryState["overlays"]>;
type OverlayEdit = { before: OverlaySnapshot; after: OverlaySnapshot };
type HistoryTimeline = { entries: HistoryState[]; index: number };

const cloneSettingsForHistory = (
  settingsToClone: EditorSettings
): EditorSettings => ({
  ...settingsToClone,
  curvePoints: cloneJson(settingsToClone.curvePoints),
  colorGrading: cloneJson(settingsToClone.colorGrading),
});

const appendHistoryEntry = (
  state: HistoryTimeline,
  entrySettings: EditorSettings,
  actionName: string,
  overlay?: OverlayEdit,
) => {
  // Legacy histories have no text state. Seed those entries once, at the
  // first edit, so undo can cross a mix of photo and lettering changes.
  let entries = state.entries.slice(0, state.index + 1);
  if (overlay && !entries[state.index].overlays) {
    entries = entries.map(entry => entry.overlays ? entry : { ...entry, overlays:overlay.before });
  }
  entries.push({ ...createHistoryState(cloneSettingsForHistory(entrySettings),actionName),
    overlays: overlay?.after ?? entries[state.index].overlays });
  const trimmed = entries.length > MAX_HISTORY_ENTRIES ? entries.slice(entries.length - MAX_HISTORY_ENTRIES) : entries;
  return { entries: trimmed, index: trimmed.length - 1 };
};

function useEditorStateController() {
  const [settings, setRenderedSettings] = useState(DEFAULT_SETTINGS);
  // Pointer release flushes history before React necessarily renders the last
  // move. Resolve edits once in event order so that flush sees the whole drag.
  const liveSettings = useRef(settings);
  const setSettings = useCallback((change: React.SetStateAction<EditorSettings>) => {
    const next = typeof change === "function" ? change(liveSettings.current) : change;
    liveSettings.current = next;
    setRenderedSettings(next);
  }, []);

  const [textOverlay, setTextOverlay] =
    useState<TextOverlaySettings>(DEFAULT_TEXT_OVERLAY);
  const [assetMetadata, setAssetMetadata] = useState<AssetMetadataSettings>(
    DEFAULT_ASSET_METADATA
  );
  const [watermark, setWatermark] =
    useState<WatermarkSettings>(DEFAULT_WATERMARK);
  const [clipboard, setClipboard] =
    useState<SerializableEditorSettings | null>(null);
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [recipeBox, setRecipeBox] = useState<RecipeBox>();
  const [sourceFile, setSourceFile] = useState<File | Blob | null>(null);
  const [documentAssets, setDocumentAssets] = useState<AssetReference[]>([]);
  const [gradeGraph, setGradeGraph] = useState<GradeGraph>(() => createDefaultGradeGraph());
  const [rawDevelop, setRawDevelop] = useState<RawDevelopState>(DEFAULT_RAW_DEVELOP_STATE);
  // Full-precision RAW pixels, keyed to the display URL they were developed for
  // so a later image can never render from a stale RAW buffer.
  const [rawSourceEntry, setRawSourceEntry] = useState<{ imageUrl: string; buffer: LinearSourceBuffer } | null>(null);
  const [sourceCameraMetadata, setSourceCameraMetadata] = useState<Record<string, string | number | null>>({});
  const [rawProgress, setRawProgress] = useState<{ progress: number; stage: string } | null>(null);
  const rawAbortRef = useRef<AbortController | null>(null);
  const runtimeAssetsRef = useRef<RuntimeAssetStore>(createRuntimeAssetStore());
  const comparisonRequest = useRef(0);
  const nativeSnapshotProvider = useRef<NativeSnapshotProvider | null>(null);
  const [imageName, setImageName] = useState("Untitled Image");
  const [imageInfo, setImageInfo] = useState<ImageFileInfo | null>(null);
  const [gridOverlayMode, setGridOverlayMode] = useState<GridOverlayMode>("none");
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);
  const [histogram, setHistogram] = useState<HistogramData | null>(null);
  // The one-click sample bypasses file import. Wait for its first rendered frame.
  const sampleReady = imageSrc === "/demo.jpg" && histogram !== null;
  useEffect(() => {
    if (sampleReady) playEditorSound("load");
  }, [sampleReady]);
  const [activeTab, setActiveTab] = useState("basic");

  // Handle tab change with tutorial check
  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);

    // Show tutorial if not seen
    if (!seenTutorials[tabId] && TUTORIAL_CONTENT[tabId]) {
      setActiveTutorial(tabId);
    }
  };

  const handleTutorialClose = () => {
    if (activeTutorial) {
      markTutorialSeen(activeTutorial);
      setSeenTutorials((prev) => ({ ...prev, [activeTutorial]: true }));
      setActiveTutorial(null);
    }
  };

  const showTutorial = (tabId: string) => {
    if (TUTORIAL_CONTENT[tabId]) {
      setActiveTutorial(tabId);
    }
  };

  // History: one state object so entries and index can never disagree. Snapshots
  // are immutable and structurally shared, so long histories stay cheap.
  const [historyState, setRenderedHistory] = useState<HistoryTimeline>(() => ({
    entries: [{ id: "init", timestamp: Date.now(), action: "Initial State", settings: DEFAULT_SETTINGS }],
    index: 0,
  }));
  const history = historyState.entries;
  const historyIndex = historyState.index;
  const historyRef = useRef(historyState);
  // An edit, a deletion and Undo can all arrive before the next render.
  // Publish the timeline immediately, including any edit flushed just now.
  const setHistoryState = useCallback((change: React.SetStateAction<HistoryTimeline>) => {
    const next = typeof change === "function" ? change(historyRef.current) : change;
    historyRef.current = next;
    setRenderedHistory(next);
  }, []);
  const historyTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Continuous edits (slider drags) are coalesced into one entry after a pause.
  const pendingHistoryRef = useRef<{ settings: EditorSettings; label: string; overlay?: OverlayEdit } | null>(null);

  // Snapshots State (image)
  const [snapshots, setSnapshots] = useState<
    { id: string; url: string; date: number }[]
  >([]);

  // Virtual copies keep alternate non-destructive recipes for the same source.
  const [settingsSnapshots, setSettingsSnapshots] = useState<VirtualCopy[]>([]);
  const [activeVirtualCopyId, setActiveVirtualCopyId] = useState<string | null>(
    null
  );
  const [diffVirtualCopyId, setDiffVirtualCopyId] = useState<string | null>(
    null
  );

  // Tutorial State
  const [seenTutorials, setSeenTutorials] = useState<Record<string, boolean>>(
    () => (typeof window === "undefined" ? {} : getSeenTutorials())
  );
  const [activeTutorial, setActiveTutorial] = useState<string | null>(null);

  // Mobile State
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Layout State
  const [isLeftSidebarOpen, setIsLeftSidebarOpen] = useState(true);
  const [isRightSidebarOpen, setIsRightSidebarOpen] = useState(true);
  const [isLookIntensityOpen, setIsLookIntensityOpen] = useState(false);
  
  // The bottom presets bar state
  const [isPresetsBarOpen, setIsPresetsBarOpen] = useState(false);
  
  // Focus Mode hides sidebars. It is automatically true if the presets bar is open.
  const [isFocusModeManual, setIsFocusModeManual] = useState(false);
  const isFocusMode = isFocusModeManual || isPresetsBarOpen;
  
  const setIsFocusMode = useCallback((val: boolean | ((prev: boolean) => boolean)) => {
    setIsFocusModeManual(prev => {
      const nextVal = typeof val === 'function' ? val(prev) : val;
      if (!nextVal) {
        setIsPresetsBarOpen(false);
      }
      return nextVal;
    });
  }, []);

  // Advanced Features State
  const [isHistogramHelpOpen, setIsHistogramHelpOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [showMobileWarning, setShowMobileWarning] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768
  );

  const [isMobileControlsExpanded, setIsMobileControlsExpanded] =
    useState(false);
  const [isPresetModalOpen, setIsPresetModalOpen] = useState(false);
  const [isReferenceOpen, setIsReferenceOpen] = useState(false);
  const [isLUTCreatorOpen, setIsLUTCreatorOpen] = useState(false);
  const [isProofSheetOpen, setIsProofSheetOpen] = useState(false);
  const [isBatchExportOpen, setIsBatchExportOpen] = useState(false);
  const [activePlateId, setActivePlateId] = useState<string>("base");
  const [photoSessions, setPhotoSessions] = useState(emptySessions);
  const [photoTool, setPhotoTool] = useState<PhotoTool | null>(null);
  const [isCommandBarOpen, setIsCommandBarOpen] = useState(false);
  const [isShortcutHelpOpen, setIsShortcutHelpOpen] = useState(false);

  // Export Settings
  const [initialExport] = useState(() => loadExportDefaults() ?? standardExport);
  const [exportFormat, setExportFormat] = useState<ExportFormat>(initialExport.format);
  const [exportProfile, setExportProfile] = useState(initialExport.profile);
  const [exportQuality, setExportQuality] = useState(initialExport.quality);
  const [exportScale, setExportScale] = useState(initialExport.scale);
  const [activeExportRecipeId, setActiveExportRecipeId] =
    useState<ExportRecipeId | null>(null);
  const applyExportDefaults = useCallback((defaults: ExportDefaults) => {
    setActiveExportRecipeId(null);
    setExportFormat(defaults.format);
    setExportProfile(defaults.profile);
    setExportQuality(defaults.quality);
    setExportScale(defaults.scale);
  }, []);
  const [performanceMode, updatePerformanceMode] = useState<PerformanceMode>(() =>
    readPreference("silvergrain:preview:1", "balanced", isPerformanceMode));
  const setPerformanceMode = useCallback((mode: PerformanceMode) => {
    updatePerformanceMode(mode);
    writePreference("silvergrain:preview:1", mode);
  }, []);
  const [compositionGuide, setCompositionGuide] =
    useState<CompositionGuide>("off");
  const activeExportRecipe = useMemo(
    () =>
      EXPORT_RECIPES.find((recipe) => recipe.id === activeExportRecipeId) ??
      null,
    [activeExportRecipeId]
  );

  // Reference match state
  const [roiMode, setRoiMode] = useState<"none" | "source">("none");
  const [matchROI, setMatchROI] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lutInputRef = useRef<HTMLInputElement>(null);
  const handleCommand = (cmd: AppCommand) => { cmd.run(); };
  const [sourceROI, setSourceROI] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [imageBounds, setImageBounds] = useState<ImageBounds | null>(null);
  const [referenceImageUrl, setReferenceImageUrl] = useState<string | null>(
    null
  );
  const exportSafetyWarnings = useMemo<ExportSafetyWarning[]>(() => {
    const warnings: ExportSafetyWarning[] = [];
    const cropped = imageInfo ? cropSize(imageInfo.width, imageInfo.height, settings.crop, exportScale) : null;
    const exportWidth = cropped
      ? cropped.width
      : imageBounds
        ? imageBounds.width * exportScale
        : null;
    const exportHeight = cropped
      ? cropped.height
      : imageBounds
        ? imageBounds.height * exportScale
        : null;

    if (
      exportWidth &&
      exportHeight &&
      Math.min(exportWidth, exportHeight) < 1200
    ) {
      warnings.push({
        title: "Small Export",
        detail: `${Math.round(exportWidth)} x ${Math.round(exportHeight)} may be low for print or large screens.`,
        tone: "warn",
      });
    }

    if (exportFormat === "image/jpeg" && exportQuality < 80) {
      warnings.push({
        title: "Compression Risk",
        detail: "JPEG quality below 80 can introduce visible artifacts.",
        tone: "warn",
      });
    }

    if (histogram && histogram.highlightClipPct > 0.02) {
      warnings.push({
        title: "Highlights Clipped",
        detail: `${(histogram.highlightClipPct * 100).toFixed(1)}% of sampled pixels are at highlight limit.`,
        tone: "warn",
      });
    }

    if (histogram && histogram.shadowClipPct > 0.05) {
      warnings.push({
        title: "Shadows Crushed",
        detail: `${(histogram.shadowClipPct * 100).toFixed(1)}% of sampled pixels are at shadow limit.`,
        tone: "warn",
      });
    }

    if (activeExportRecipeId === "client-proof" && !watermark.enabled) {
      warnings.push({
        title: "Proof Watermark Off",
        detail:
          "Client proof exports usually need a visible watermark or delivery mark.",
        tone: "warn",
      });
    }

    if (!assetMetadata.creator.trim() && !assetMetadata.copyright.trim()) {
      warnings.push({
        title: "Rights Metadata Missing",
        detail:
          "Creator and copyright fields are empty for this export session.",
        tone: "warn",
      });
    }

    if (!activeExportRecipe) {
      warnings.push({
        title: "Custom Delivery",
        detail:
          "No export recipe is selected, so this output uses manual settings.",
        tone: "info",
      });
    }

    if (exportScale >= 4) {
      warnings.push({
        title: "Large Render",
        detail: "4x export can take longer and create a much larger file.",
        tone: "info",
      });
    }

    return warnings;
  }, [
    activeExportRecipe,
    activeExportRecipeId,
    assetMetadata.copyright,
    assetMetadata.creator,
    exportFormat,
    exportQuality,
    exportScale,
    histogram,
    imageBounds,
    imageInfo,
    settings.crop,
    watermark.enabled,
  ]);
  const diffVirtualCopy = useMemo(
    () =>
      settingsSnapshots.find((copy) => copy.id === diffVirtualCopyId) ?? null,
    [diffVirtualCopyId, settingsSnapshots]
  );
  const editDiffs = useMemo(() => {
    if (!diffVirtualCopy) return [];
    return collectSettingDiffs(
      serializeEditorSettings(settings),
      serializeEditorSettings(diffVirtualCopy.settings)
    ).slice(0, 80);
  }, [diffVirtualCopy, settings]);

  // Tone Curve State (Derived)
  const [activeCurveChannel, setActiveCurveChannel] = useState<
    "master" | "red" | "green" | "blue"
  >("master");

  const rawSource = rawSourceEntry && rawSourceEntry.imageUrl === imageSrc ? rawSourceEntry.buffer : null;

  const addToHistory = useCallback((newSettings: EditorSettings, actionName: string) => {
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    const pending = pendingHistoryRef.current;
    pendingHistoryRef.current = null;
    setHistoryState((state) => appendHistoryEntry(pending?.overlay ?
      appendHistoryEntry(state,pending.settings,pending.label,pending.overlay) : state,newSettings,actionName));
  }, [setHistoryState]);

  const flushPendingHistory = useCallback(() => {
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    const pending = pendingHistoryRef.current;
    pendingHistoryRef.current = null;
    if (pending) setHistoryState((state) => appendHistoryEntry(state, pending.settings, pending.label, pending.overlay));
  }, [setHistoryState]);

  // A drag (slider, wheel, curve point) is one undo step: while a pointer is
  // down, edits coalesce; releasing commits immediately. Keyboard edits settle
  // after a short pause instead.
  const pointerDownRef = useRef(false);
  useEffect(() => {
    const down = () => {
      if (!pointerDownRef.current) flushPendingHistory();
      pointerDownRef.current = true;
    };
    const up = () => {
      pointerDownRef.current = false;
      flushPendingHistory();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, [flushPendingHistory]);

  const scheduleHistoryEntry = useCallback((newSettings: EditorSettings, actionName: string) => {
    if (pendingHistoryRef.current?.overlay) flushPendingHistory();
    pendingHistoryRef.current = { settings: newSettings, label: actionName };
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    if (pointerDownRef.current) return;
    historyTimeoutRef.current = setTimeout(flushPendingHistory, 500);
  }, [flushPendingHistory]);

  // Only user edits pass through these dispatchers. Restores and new files
  // write the base state directly and cannot create spurious undo entries.
  const liveOverlays = useRef({text:textOverlay,watermark});
  useLayoutEffect(() => { liveOverlays.current = {text:textOverlay,watermark}; }, [textOverlay,watermark]);
  const editOverlays = (after:OverlaySnapshot, label:string) => {
    const pending = pendingHistoryRef.current;
    if (pending && pending.label !== label) flushPendingHistory();
    const before = pendingHistoryRef.current?.overlay?.before ?? liveOverlays.current;
    liveOverlays.current = after;
    setTextOverlay(after.text);
    setWatermark(after.watermark);
    pendingHistoryRef.current = {settings:liveSettings.current,label,overlay:{before,after}};
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    if (!pointerDownRef.current) historyTimeoutRef.current = setTimeout(flushPendingHistory,500);
  };
  const editText:React.Dispatch<React.SetStateAction<TextOverlaySettings>> = change => {
    const current = liveOverlays.current;
    const text = typeof change === "function" ? change(current.text) : change;
    if (text !== current.text) editOverlays({...current,text},"Edit text");
  };
  const deleteTitleLayer = useCallback((id: string): boolean => {
    const before = liveOverlays.current;
    const doc = resolveTitles(before.text);
    const titles = removeTitleLayer(doc, id);
    if (titles === doc) return false;

    // A just-added sticker or the final keystroke must survive the first Undo.
    flushPendingHistory();
    const after = { ...before, text: { ...before.text, titles } };
    liveOverlays.current = after;
    setTextOverlay(after.text);
    setHistoryState(appendHistoryEntry(historyRef.current, liveSettings.current, "Delete text layer", { before, after }));
    return true;
  }, [flushPendingHistory, setHistoryState]);

  const editWatermark:React.Dispatch<React.SetStateAction<WatermarkSettings>> = change => {
    const current = liveOverlays.current;
    const next = typeof change === "function" ? change(current.watermark) : change;
    if (next !== current.watermark) editOverlays({...current,watermark:next},"Edit watermark");
  };

  /** Moves through history; an edit still waiting to be recorded is committed first. */
  const navigateHistory = useCallback((target: (state: HistoryTimeline) => number) => {
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    let state = historyRef.current;
    const pending = pendingHistoryRef.current;
    pendingHistoryRef.current = null;
    if (pending) state = appendHistoryEntry(state, pending.settings, pending.label, pending.overlay);
    const index = Math.max(0, Math.min(state.entries.length - 1, target(state)));
    const next = { entries: state.entries, index };
    setHistoryState(next);
    if (index !== state.index || pending) {
      const entry = state.entries[index];
      setSettings(entry.settings);
      if (entry.overlays) {
        liveOverlays.current = entry.overlays;
        setTextOverlay(entry.overlays.text);
        setWatermark(entry.overlays.watermark);
      }
    }
  }, [setSettings, setHistoryState]);

  const handleUndo = useCallback(() => navigateHistory((state) => state.index - 1), [navigateHistory]);
  const handleRedo = useCallback(() => navigateHistory((state) => state.index + 1), [navigateHistory]);
  const handleJumpToHistory = useCallback((index: number) => navigateHistory(() => index), [navigateHistory]);

  const handleClearHistory = () => {
    setHistoryState((state) => ({ entries: [state.entries[state.index]], index: 0 }));
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const key = e.key.toLowerCase();
      if ((e.metaKey || e.ctrlKey) && key === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
      if ((e.metaKey || e.ctrlKey) && key === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleUndo, handleRedo]);

  const [brushSize, setBrushSize] = useState(0.3);
  const [brushFeather, setBrushFeather] = useState(0.5);
  const [brushErasing, setBrushErasing] = useState(false);

  // Load preset from localStorage if coming from presets page
  React.useEffect(() => {
    const presetData = localStorage.getItem(STORAGE_KEYS.presetPreview);
    if (presetData) {
      try {
        const presetSettings = JSON.parse(
          presetData
        ) as Partial<EditorSettings>;
        setSettings((prev) => ({
          ...hydrateEditorSettings({ ...prev, ...presetSettings }),
          lutTexture: prev.lutTexture,
          compareTexture: prev.compareTexture,
        }));
        localStorage.removeItem(STORAGE_KEYS.presetPreview);
      } catch (err) {
        console.error("Failed to load preset:", err);
      }
    }
  }, [setSettings]);

  const updateSetting = (
    key: EditorSettingKey,
    value: EditorSettingValue | string
  ) => {
    if (key === "compareTexture" && value === null) comparisonRequest.current += 1;
    const newVal =
      typeof value === "string" &&
      !isNaN(parseFloat(value)) &&
      isFinite(Number(value))
        ? parseFloat(value)
        : value;

    setSettings((prev) => {
      const newSettings = { ...prev, [key]: newVal } as EditorSettings;

      const label = key
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (str) => str.toUpperCase());
      scheduleHistoryEntry(newSettings, `Change ${label}`);

      return newSettings;
    });
  };

  /** Applies several settings as one edit (one undo step). */
  const updateSettings = (patch: Partial<EditorSettings> | ((previous: EditorSettings) => Partial<EditorSettings>), label: string) => {
    setSettings((prev) => {
      const next = { ...prev, ...(typeof patch === "function" ? patch(prev) : patch) };
      scheduleHistoryEntry(next, label);
      return next;
    });
    if ((label.startsWith("Film: ") && liveSettings.current.filmEmulation !== "none") ||
        label.startsWith("Apply Stock: ")) playEditorSound("develop");
  };

  /** Commits a completed tool session as a discrete edit. */
  const commitSettings = (patch: Partial<EditorSettings>, label: string) => {
    const next = { ...settings, ...patch };
    flushPendingHistory();
    setSettings(next);
    addToHistory(next, label);
    if (label.startsWith("Apply look") || label.startsWith("Playground: ")) playEditorSound("develop");
  };

  /** Applies params to one adjustment plate as one edit. */
  const updatePlateParams = (plateId: string, patch: Partial<EditorSettings>, label: string) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        adjustmentLayers: prev.adjustmentLayers.map((layer) => layer.id === plateId ? { ...layer, params: { ...layer.params, ...patch } } : layer),
      };
      scheduleHistoryEntry(next, label);
      return next;
    });
  };

  async function redevelopRaw(state:RawDevelopState){
    if(!rawDevelop.enabled || !sourceFile || rawAbortRef.current)return;
    const runtime=runtimeAssetsRef.current;
    const file=sourceFile instanceof File?sourceFile:new File([sourceFile],imageName||"original.raw",{type:sourceFile.type});
    const controller=new AbortController();
    rawAbortRef.current=controller;
    try{
      const result=await decodeRawFile(file,state,controller.signal,(progress,stage)=>{if(!controller.signal.aborted)setRawProgress({progress,stage})});
      if(controller.signal.aborted || runtime!==runtimeAssetsRef.current)return;
      if(result.width!==imageInfo?.width||result.height!==imageInfo.height)throw new Error("This decoder changes the frame size. Keep the current development to preserve mask alignment.");
      const previous=runtime.sourceUrl;
      const url=URL.createObjectURL(result.preview);
      runtime.sourceUrl=url;
      runtime.rawWorkingBuffer={width:result.width,height:result.height,pixels:result.pixels16};
      setRawSourceEntry({imageUrl:url,buffer:runtime.rawWorkingBuffer});
      setRawDevelop(result.rawDevelop);setSourceCameraMetadata(result.metadata);setImageSrc(url);
      if(previous?.startsWith("blob:")) URL.revokeObjectURL(previous);
    }catch(e){if(!controller.signal.aborted)void showError(e instanceof Error?e.message:String(e))}
    finally{if(rawAbortRef.current===controller){rawAbortRef.current=null;setRawProgress(null)}}
  }
  // Only switch documents after the replacement has decoded. A failed
  // open must leave even the pending keyboard edit on the original intact.
  const endDocumentInteraction = useCallback(() => {
    if (historyTimeoutRef.current) clearTimeout(historyTimeoutRef.current);
    pendingHistoryRef.current = null;
    pointerDownRef.current = false;
    comparisonRequest.current += 1;
    setHistogram(null);
    setActivePlateId("base");
    setIsExportModalOpen(false);
  }, []);

  const loadImageFile = useCallback(async (file: File) => {
    rawAbortRef.current?.abort();
    const controller = new AbortController();
    rawAbortRef.current = controller;
    setRawProgress(null);
    try {
      let displayFile: File | Blob = file;
      let nextImageInfo: ImageFileInfo;
      let cameraMetadata: Record<string, string | number | null> = {};
      let rawWorkingBuffer: RuntimeAssetStore["rawWorkingBuffer"];
      let rawDevelopment = DEFAULT_RAW_DEVELOP_STATE;
      if (isRawFile(file)) {
        const developed = await decodeRawFile(file, DEFAULT_RAW_DEVELOP_STATE, controller.signal, (progress, stage) => {
          if (!controller.signal.aborted) setRawProgress({ progress, stage });
        });
        displayFile = developed.preview;
        nextImageInfo = { width: developed.width, height: developed.height, fileType: file.type || "application/octet-stream", fileSize: file.size };
        cameraMetadata = developed.metadata;
        rawDevelopment = developed.rawDevelop;
        rawWorkingBuffer = { width: developed.width, height: developed.height, pixels: developed.pixels16 };
      } else {
        displayFile = await decoderInput(file, controller.signal);
        const probeUrl = URL.createObjectURL(displayFile);
        try {
          nextImageInfo = await getImageFileInfo(probeUrl, file);
        } finally {
          URL.revokeObjectURL(probeUrl);
        }
      }
      if (controller.signal.aborted) return false;
      const objectUrl = URL.createObjectURL(displayFile);
      endDocumentInteraction();
      // Only fresh imports use app defaults. Drafts, projects and RAW redevelopment
      // have their own paths and must retain the photo's export profile.
      const defaults = loadExportDefaults();
      if (defaults) applyExportDefaults(defaults);
      // A look chosen in Presets before the first import belongs to it.
      // Subsequent photos get their own grade, masks and undo timeline.
      if (imageSrc) {
        setSettings(DEFAULT_SETTINGS);
        setHistoryState({ entries: [createHistoryState(DEFAULT_SETTINGS, "Initial State")], index: 0 });
        setSettingsSnapshots([]);
        setActiveVirtualCopyId(null);
        setDiffVirtualCopyId(null);
        setSnapshots(current => {
          current.forEach(snapshot => URL.revokeObjectURL(snapshot.url));
          return [];
        });
        setTextOverlay(DEFAULT_TEXT_OVERLAY);
      }
      setRecipeBox(undefined);
      setRawDevelop(rawDevelopment);
      setImageSrc(prevSrc => {
        if (prevSrc && prevSrc.startsWith('blob:')) {
          URL.revokeObjectURL(prevSrc);
        }
        return objectUrl;
      });
      setImageName(file.name);
      setImageInfo(nextImageInfo);
      setSourceFile(file);
      setPhotoSessions(emptySessions);
      setPhotoTool(null);
      setDocumentAssets([]);
      setGradeGraph(createDefaultGradeGraph());
      runtimeAssetsRef.current = createRuntimeAssetStore();
      runtimeAssetsRef.current.sourceFile = file;
      runtimeAssetsRef.current.sourceUrl = objectUrl;
      runtimeAssetsRef.current.rawWorkingBuffer = rawWorkingBuffer;
      setRawSourceEntry(rawWorkingBuffer ? { imageUrl: objectUrl, buffer: rawWorkingBuffer } : null);
      setSourceCameraMetadata(cameraMetadata);
      setAssetMetadata({
        ...DEFAULT_ASSET_METADATA,
        title: toFileStem(file.name).replace(/_/g, " "),
        description: [cameraMetadata.cameraMake, cameraMetadata.cameraModel].filter(Boolean).join(" "),
      });
      setWatermark(DEFAULT_WATERMARK);
      playEditorSound("load");
      return true;
    } catch (error) {
      if (!controller.signal.aborted) {
        console.error("Failed to open image:", error);
        void showError(error instanceof Error ? error.message : "Could not open this image file.");
      }
      return false;
    } finally {
      if (rawAbortRef.current === controller) {
        rawAbortRef.current = null;
        setRawProgress(null);
      }
    }
  }, [imageSrc, endDocumentInteraction, applyExportDefaults, setSettings, setHistoryState]);

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void loadImageFile(file);
    }
    event.target.value = "";
  };

  const openImagePicker = useCallback(() => {
    if (isDesktopApp()) {
      void pickDesktopFile("photo").catch((error) => void showError(error instanceof Error ? error.message : "Could not open the photo."));
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = STILL_FILE_ACCEPT;
    input.onchange = (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) {
        void loadImageFile(file);
      }
    };
    input.click();
  }, [loadImageFile]);

  // Every LUT source (file, LUT Creator, Palette Match) is installed as a .cube
  // asset so the grade renders identically and round-trips through archives.
  const installCubeLut = async (cubeText: string, originalName: string): Promise<boolean> => {
    const runtime = runtimeAssetsRef.current;
    const lut = parseCubeData(cubeText);
    if (!lut) return false;
    const file = new File([cubeText], originalName, { type: "application/x-cube-lut" });
    const sha256 = await sha256Hex(file);
    const asset: AssetReference = {
      id: `lut-${sha256.slice(0, 16)}`,
      kind: "lut",
      sha256,
      path: `assets/luts/${sha256}.cube`,
      mimeType: "application/x-cube-lut",
      byteLength: file.size,
      originalName,
      lutMetadata: {
        size: lut.size,
        domainMin: lut.domainMin,
        domainMax: lut.domainMax,
        ...(lut.title ? { title: lut.title } : {}),
      },
    };
    if (runtime !== runtimeAssetsRef.current) return false;
    const texture = createLut3DTexture(lut);
    runtime.lutFiles.set(asset.id, file);
    setDocumentAssets((current) => [...current.filter((item) => item.kind !== "lut"), asset]);
    setSettings((prev) => ({ ...prev, lutTexture: texture, lutStrength: 1.0 }));
    addToHistory({ ...settings, lutTexture: texture, lutStrength: 1.0 }, `Apply LUT: ${lut.title ?? originalName}`);
    return true;
  };

  const handleApplyGeneratedLut = async (lut: CubeLutData) => {
    const name = `${(lut.title ?? "custom-lut").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.cube`;
    await installCubeLut(serializeCubeLUT(lut), name);
  };

  const handleLutUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const runtime = runtimeAssetsRef.current;
    file.text()
      .then((text) => runtime !== runtimeAssetsRef.current || installCubeLut(text, file.name))
      .then((installed) => { if (!installed) void showError("Failed to parse LUT file"); })
      .catch(() => void showError("Failed to read LUT file"));
  };

  const importSecondExposure = async (file: File, timeBrush = false) => {
    const runtime = runtimeAssetsRef.current;
    const { asset, blob } = await makeExposureAsset(file);
    if (runtime !== runtimeAssetsRef.current) return;
    runtime.exposureFiles ??= new Map();
    runtime.exposureFiles.set(asset.id, blob);
    setDocumentAssets((assets) => [...assets.filter((entry) => entry.id !== asset.id), asset]);
    if (timeBrush) commitSettings({ secondExposure: normalizeExposure({ assetId: asset.id, name: file.name, opacity: 1 }) }, "Time Brush");
    else updateSettings({ secondExposure: normalizeExposure({ assetId: asset.id, name: file.name }) }, "Add Second Exposure");
  };

  const handleFontUpload = async (file: File) => {
    const runtime = runtimeAssetsRef.current;
    if (!/\.(woff2|ttf|otf)$/i.test(file.name)) throw new Error("Silvergrain embeds .woff2, .ttf, or .otf fonts only.");
    const sha256 = await sha256Hex(file);
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "woff2";
    const family = `Intaglio-${sha256.slice(0, 12)}`;
    const face = new FontFace(family, await file.arrayBuffer());
    await face.load();
    if (runtime !== runtimeAssetsRef.current) return;
    document.fonts.add(face);
    const asset: AssetReference = { id: `font-${sha256.slice(0, 16)}`, kind: "font", sha256, path: `assets/fonts/${sha256}.${extension}`, mimeType: file.type || `font/${extension}`, byteLength: file.size, originalName: file.name };
    runtimeAssetsRef.current.fontFiles.set(asset.id, file);
    setDocumentAssets((current) => [...current.filter((item) => item.id !== asset.id), asset]);
    return family;
  };

  const hydratePortableAssets = useCallback(async (
    restoredSettings: EditorSettings,
    assets: AssetReference[],
    runtime: RuntimeAssetStore,
  ): Promise<EditorSettings> => {
    const exposures = assets.filter((asset) => asset.kind === "exposure");
    for (const asset of exposures) {
      const blob = runtime.exposureFiles?.get(asset.id);
      if (!blob) throw new Error("The second exposure is missing from the project.");
      await prepareExposure(asset.id, blob);
    }
    if (restoredSettings.secondExposure && !exposures.some((asset) => asset.id === restoredSettings.secondExposure?.assetId)) {
      throw new Error("The project refers to an unavailable second exposure.");
    }
    let lutTexture: THREE.Data3DTexture | null = restoredSettings.lutTexture;
    const lutAsset = assets.find((asset) => asset.kind === "lut");
    if (lutAsset) {
      const bytes = runtime.lutFiles.get(lutAsset.id);
      if (!bytes) throw new Error(`Embedded LUT ${lutAsset.originalName ?? lutAsset.id} is missing.`);
      lutTexture = parseCubeLUT(await bytes.text());
      if (!lutTexture) throw new Error(`Embedded LUT ${lutAsset.originalName ?? lutAsset.id} is invalid.`);
    }
    for (const asset of assets.filter((item) => item.kind === "font")) {
      const bytes = runtime.fontFiles.get(asset.id);
      if (!bytes) throw new Error(`Embedded font ${asset.originalName ?? asset.id} is missing.`);
      const family = `Intaglio-${asset.sha256.slice(0, 12)}`;
      if (!Array.from(document.fonts).some(face => face.family === family)) {
        const face = new FontFace(family, await bytes.arrayBuffer());
        await face.load();
        document.fonts.add(face);
      }
    }
    return { ...restoredSettings, lutTexture };
  }, []);

  const handlePaletteHeist = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const runtime = runtimeAssetsRef.current;
    const reader = new FileReader();
    reader.onload = async (e) => {
      const refUrl = e.target?.result as string;
      if (!imageSrc) return;
      try {
        const lut = await generatePaletteMatchLut(imageSrc, refUrl);
        if (runtime === runtimeAssetsRef.current) await handleApplyGeneratedLut(lut);
      } catch (err) {
        console.error("Reference match failed", err);
        void showError("Failed to match palette.");
      }
    };
    reader.readAsDataURL(file);
  };

  // ===========================================
  // RECIPE & PRESET & CLIPBOARD MANAGEMENT
  // ===========================================

  const handleApplyRecipe = useCallback((recipeId: string, intensity: number = 1.0) => {
    const recipe = PRESETS.find(p => p.id === recipeId);
    if (!recipe) return;
    // The strength slider reapplies the selected recipe on every movement.
    const applying = liveSettings.current.appliedRecipeId !== recipe.id;
    setSettings(prev => {
      const newSettings = applyRecipe(prev, recipe, intensity);
      scheduleHistoryEntry(newSettings, `Apply ${recipe.name}`);
      return newSettings;
    });
    if (applying) playEditorSound("develop");
  }, [scheduleHistoryEntry, setSettings]);

  // Get serializable settings (exclude textures and non-JSON-safe values)
  const getSerializableSettings = useCallback(
    () => serializeEditorSettings(settings),
    [settings]
  );

  // Apply a portable Silvergrain V2 recipe (.slvr, .etchlook or legacy .int) to the open photo. Generic JSON is unsupported.
  const applyRecipeFile = useCallback(async (file: File) => {
    const destination = runtimeAssetsRef.current;
    try {
      if (!isRecipeFilename(file.name)) throw new Error(`Choose a V2 recipe file (.${FORMAT.recipeExtension}, .etchlook or .int).`);
      const { manifest, runtime } = await openIntaglioContainer(file);
      if (manifest.kind !== "recipe") throw new Error(`Choose a .${FORMAT.recipeExtension} recipe, not a project file.`);
      if (manifest.document.publicEdition === true) {
        if (destination !== runtimeAssetsRef.current) return;
        const edition = applyEdition(liveSettings.current, manifest.document.editorSettingsSnapshot);
        flushPendingHistory();
        setSettings(edition);
        setRecipeBox(readBox(manifest.document.recipeBox));
        addToHistory(edition, `Apply look · ${manifest.document.title}`);
        playEditorSound("develop");
        return;
      }
      compileGradeGraph(manifest.document.graph);
      const recipeSettings = await hydratePortableAssets(hydrateEditorSettings(manifest.document.editorSettingsSnapshot), manifest.document.assets, runtime);
      if (destination !== runtimeAssetsRef.current) return;
      const mergedSettings: EditorSettings = {
        ...settings,
        ...recipeSettings,
        crop: manifest.document.editorSettingsSnapshot.crop === undefined ? settings.crop : recipeSettings.crop,
        compareTexture: settings.compareTexture,
      };
      setSettings(mergedSettings);
      setRecipeBox(readBox(manifest.document.recipeBox));
      setGradeGraph(manifest.document.graph);
      // A previous version or undo step may still refer to the exposure.
      const incoming = manifest.document.assets.filter(asset => asset.kind === "lut" || asset.kind === "font");
      setDocumentAssets(current => [
        ...current.filter(asset => asset.kind !== "lut" && !incoming.some(item => item.id === asset.id)),
        ...incoming,
      ]);
      for (const [id, blob] of runtime.lutFiles) runtimeAssetsRef.current.lutFiles.set(id, blob);
      for (const [id, blob] of runtime.fontFiles) runtimeAssetsRef.current.fontFiles.set(id, blob);
      addToHistory(mergedSettings, `Load Recipe: ${manifest.document.title}`);
      playEditorSound("develop");
    } catch (error) {
      console.error("Failed to load Silvergrain recipe:", error);
      void showError(error instanceof Error ? error.message : `Invalid or unsupported .${FORMAT.recipeExtension} recipe.`);
    }
  }, [settings, addToHistory, hydratePortableAssets, setSettings, flushPendingHistory]);

  const handleLoadPreset = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) await applyRecipeFile(file);
  };

  // Copy settings to system clipboard
  const handleCopySettings = async () => {
    try {
      const presetData = {
        version: "2.5",
        settings: getSerializableSettings(),
      };
      await navigator.clipboard.writeText(JSON.stringify(presetData));
      // Also store internally for fallback
      setClipboard(getSerializableSettings());
    } catch {
      // Fallback to internal clipboard
      setClipboard(getSerializableSettings());
    }
  };

  // Settings can cross documents. Asset IDs and textures belong to the
  // destination, unless it already contains the referenced photograph.
  const handlePasteSettings = async () => {
    const runtime = runtimeAssetsRef.current;
    let patch: Partial<SerializableEditorSettings> | null;
    try {
      const text = await navigator.clipboard.readText();
      patch = JSON.parse(text)?.settings ?? null;
    } catch {
      patch = clipboard;
    }
    if (!patch || runtime !== runtimeAssetsRef.current) return;
    const merged: EditorSettings = {
      ...settings, ...patch,
      lutTexture: settings.lutTexture,
      compareTexture: settings.compareTexture,
    };
    if (merged.secondExposure && !runtime.exposureFiles?.has(merged.secondExposure.assetId)) {
      merged.secondExposure = settings.secondExposure;
    }
    setSettings(merged);
    addToHistory(merged, "Paste Settings");
  };

  const applyExportRecipe = useCallback((recipe: ExportRecipe) => {
    setActiveExportRecipeId(recipe.id);
    setExportFormat(recipe.format);
    setExportQuality(recipe.quality);
    setExportScale(recipe.scale);
  }, []);

  const captureProject = useCallback(async (runtime = runtimeAssetsRef.current) => {
      if (!imageSrc || !imageInfo) throw new Error("Open a photograph first.");
      // A keyboard or pointer edit may still be inside the undo coalescing window.
      const pending = pendingHistoryRef.current;
      const timeline = pending?.settings === settings
        ? appendHistoryEntry({ entries: history, index: historyIndex }, settings, pending.label, pending.overlay)
        : { entries: history, index: historyIndex };
      let portableSource = sourceFile ?? runtime.sourceFile;
      if (!portableSource) {
        const response = await fetch(imageSrc);
        if (!response.ok) throw new Error("The original photograph is no longer available.");
        portableSource = await response.blob();
      }
      runtime.sourceFile = portableSource;
      const document = await createIntaglioDocument({
        title: assetMetadata.title || toFileStem(imageName),
        sourceFile: portableSource,
        sourceName: imageName,
        imageInfo,
        settings,
        textOverlay,
        watermark,
        metadata: assetMetadata,
        exportFormat,
        exportProfile,
        exportQuality,
        exportScale,
        exportRecipeId: activeExportRecipeId,
        assets: documentAssets,
        graph: gradeGraph,
        rawDevelop,
        cameraMetadata: sourceCameraMetadata,
        history: timeline.entries.map((entry,i) => ({
          id: entry.id,
          timestamp: entry.timestamp,
          action: entry.action,
          ...(entry.overlays && entry.overlays!==timeline.entries[i-1]?.overlays && {overlays:cloneJson(entry.overlays)}),
          settings: serializeEditorSettings(entry.settings),
        })),
        historyIndex: timeline.index,
        virtualCopies: settingsSnapshots.map((copy) => ({
          id: copy.id,
          name: copy.name,
          timestamp: copy.timestamp,
          settings: serializeEditorSettings(copy.settings),
        })),
        activeVirtualCopyId,
      });
      if (recipeBox) document.recipeBox = recipeBox;
      const photoFiles = await capturePhotoTools(document, photoSessions);
      // Keep an immutable media list for an in-flight save. Resetting the
      // next edit may drop files that this checkpoint still references.
      return { snapshot: { document, textOverlay, watermark }, runtime: { ...runtime, photoFiles } };
  }, [
    activeExportRecipeId,
    exportFormat,
    exportProfile,
    exportQuality,
    exportScale,
    recipeBox,
    assetMetadata,
    documentAssets,
    photoSessions,
    gradeGraph,
    rawDevelop,
    sourceCameraMetadata,
    history,
    historyIndex,
    settingsSnapshots,
    activeVirtualCopyId,
    imageName,
    imageInfo,
    imageSrc,
    settings,
    sourceFile,
    textOverlay,
    watermark,
  ]);

  const [draftStatus, setDraftStatus] = useState("");
  const [resuming, setResuming] = useState(false);
  const draftKeys = useRef(new WeakMap<RuntimeAssetStore, DraftKey>());
  const writes = useRef(Promise.resolve());
  const failedDrafts = useRef(new WeakSet<RuntimeAssetStore>());
  const pendingEdits = useRef(new WeakMap<RuntimeAssetStore, number>());

  const manualCopies = useRef(new WeakMap<RuntimeAssetStore, number>());
  const offeredDownloads = useRef(new WeakMap<RuntimeAssetStore, number>());
  const handleSaveProjectSession = useCallback(async () => {
    try {
      const sourceRuntime = runtimeAssetsRef.current;
      const revision = pendingEdits.current.get(sourceRuntime);
      const { snapshot, runtime } = await captureProject();
      const archive = await createIntaglioContainer("project", snapshot.document, runtime);
      const saved = await triggerContainerDownload(archive, toFileStem(imageName) + "_" + createTimestampSlug() + "." + ARCHIVE_FILE_EXTENSION);
      if (saved && revision !== undefined && revision === pendingEdits.current.get(sourceRuntime)) {
        // An anchor click only requests a download. Keep the unload warning
        // and ask about the file before replacing an unsaved browser edit.
        const desktop = isDesktopApp();
        (desktop ? manualCopies : offeredDownloads).current.set(sourceRuntime, revision);
        if (failedDrafts.current.has(sourceRuntime) && runtimeAssetsRef.current === sourceRuntime)
          setDraftStatus(desktop ? "Project saved · autosave unavailable" : "Local save failed — check your download");
      }
    } catch (error) {
      void showError(error instanceof Error ? error.message : "Could not save the project.");
    }
  }, [captureProject, imageName]);

  const handleSaveRecipe = useCallback(async (recipe: { name: string; description: string; settings: Partial<SerializableEditorSettings>; box?: RecipeBox }) => {
    try {
      const recipeSettings = hydrateEditorSettings(recipe.settings);
      recipeSettings.secondExposure = null;
      // Runtime textures are resolved from embedded asset bytes on import.
      recipeSettings.lutTexture = settings.lutStrength > 0 ? settings.lutTexture : null;
      recipeSettings.lutStrength = settings.lutStrength > 0 ? settings.lutStrength : 0;
      const reusableAssets = documentAssets.filter((asset) => asset.kind === "lut" || asset.kind === "font");
      const document = await createIntaglioDocument({
        title: recipe.name || "Untitled Recipe",
        sourceFile: null,
        sourceName: "",
        imageInfo: null,
        settings: recipeSettings,
        textOverlay,
        watermark,
        metadata: { ...assetMetadata, description: recipe.description },
        exportFormat,
        exportProfile,
        exportQuality,
        exportScale,
        exportRecipeId: activeExportRecipeId,
        assets: reusableAssets,
        graph: gradeGraph,
        rawDevelop,
      });
      if (recipe.box) document.recipeBox=recipe.box;
      const archive = await createIntaglioContainer("recipe", document, runtimeAssetsRef.current);
      await triggerContainerDownload(archive, `${toFileStem(recipe.name || "recipe")}.${FORMAT.recipeExtension}`);
    } catch (error) {
      console.error("Failed to save Silvergrain recipe:", error);
      void showError(error instanceof Error ? error.message : "Could not create a portable Silvergrain recipe.");
    }
  }, [activeExportRecipeId, assetMetadata, documentAssets, exportFormat, exportProfile, exportQuality, exportScale, gradeGraph, rawDevelop, settings.lutStrength, settings.lutTexture, textOverlay, watermark]);

  const applyProjectSession = useCallback(async (document: IntaglioDocumentV2, runtime: RuntimeAssetStore, signal: AbortSignal) => {
    compileGradeGraph(document.graph);
    const restoredSettings = await hydratePortableAssets(hydrateEditorSettings({
      ...document.editorSettingsSnapshot,
      crop: document.editorSettingsSnapshot.crop ?? document.geometry.crop,
    }), document.assets, runtime);
    const restoredExport = document.exportProfiles.find((profile) => profile.id === document.activeExportProfileId) ?? document.exportProfiles[0];
    const source = document.source;
    if (!source || !runtime.sourceFile) throw new Error("This project does not contain its original photograph.");
    const restoredTools = await restorePhotoTools(document, runtime);
    let displayUrl = runtime.sourceUrl;
    if (document.rawDevelop.enabled) {
      const rawName = source.originalName || "restored.raw";
      const rawFile = new File([runtime.sourceFile], rawName, { type: source.mimeType, lastModified: 0 });
      signal.throwIfAborted();
      const developed = await decodeRawFile(rawFile, document.rawDevelop, signal, (progress, stage) => {
        if (!signal.aborted) setRawProgress({ progress, stage });
      });
      signal.throwIfAborted();
      displayUrl = URL.createObjectURL(developed.preview);
      runtime.rawWorkingBuffer = { width: developed.width, height: developed.height, pixels: developed.pixels16 };
      if (runtime.sourceUrl?.startsWith("blob:")) URL.revokeObjectURL(runtime.sourceUrl);
      runtime.sourceUrl = displayUrl;
    }
    if (!displayUrl) throw new Error("This project cannot create a display proxy for its photograph.");
    signal.throwIfAborted();
    endDocumentInteraction();
    setRawSourceEntry(runtime.rawWorkingBuffer ? { imageUrl: displayUrl, buffer: runtime.rawWorkingBuffer } : null);
    setImageSrc((current) => {
      if (current?.startsWith("blob:")) URL.revokeObjectURL(current);
      return displayUrl;
    });
    setSourceFile(runtime.sourceFile);
    runtimeAssetsRef.current = runtime;
    setPhotoSessions(restoredTools);
    setPhotoTool(null);
    // Attachments live with the individual tools. Rebuild the table on
    // capture so removing a frame really removes it from the next archive.
    runtime.photoFiles?.clear();
    setDocumentAssets(document.assets.filter((asset) => asset.kind !== "source" && asset.kind !== "photo-tool"));
    setGradeGraph(document.graph);
    setRawDevelop(document.rawDevelop);
    setSourceCameraMetadata(source.cameraMetadata);
    setImageName(source.originalName || "Restored Archive");
    setRecipeBox(readBox(document.recipeBox));
    setImageInfo({ width: source.width, height: source.height, fileType: source.mimeType, fileSize: source.byteLength });
    setSettings(restoredSettings);
    setSnapshots((current) => {
      current.forEach((snapshot) => URL.revokeObjectURL(snapshot.url));
      return document.assets.filter((asset) => asset.kind === "comparison").map((asset) => {
        const blob = runtime.comparisonFiles.get(asset.id);
        if (!blob) throw new Error(`Comparison snapshot ${asset.id} is missing.`);
        return {
          id: asset.id,
          url: URL.createObjectURL(blob),
          date: asset.createdAt ? Date.parse(asset.createdAt) : Date.now(),
        };
      });
    });
    const subtitle = document.overlays.textBlocks.find((block) => block.role === "subtitle");
    const date = document.overlays.textBlocks.find((block) => block.role === "date");
    const billing = document.overlays.textBlocks.find((block) => block.role === "billing");
    setTextOverlay({
      ...DEFAULT_TEXT_OVERLAY,
      subtitleEnabled: subtitle?.enabled ?? false,
      subtitleText: subtitle?.text ?? "",
      subtitleX: ((subtitle?.x ?? 0.5) - 0.5) * 100,
      subtitleY: (1 - (subtitle?.y ?? 0.7)) * 100,
      dateEnabled: date?.enabled ?? false,
      dateText: date?.text ?? "",
      dateX: ((date?.x ?? 0.5) - 0.5) * 100,
      dateY: ((date?.y ?? 0.2) - 0.2) * 100,
      billingBlockEnabled: billing?.enabled ?? false,
      billingBlockText: billing?.text ?? "",
      billingX: ((billing?.x ?? 0.5) - 0.5) * 100,
      billingY: (1 - (billing?.y ?? 0.95)) * 100,
      customFontEnabled: Boolean(subtitle?.fontAssetId),
      customFontName: subtitle?.fontFamily ?? DEFAULT_TEXT_OVERLAY.customFontName,
      titles: document.overlays.titles,
    });
    setAssetMetadata(hydrateAssetMetadata(document.metadata as Partial<AssetMetadataSettings>));
    setWatermark(hydrateWatermark({
      enabled: document.overlays.watermark.enabled,
      text: document.overlays.watermark.text,
      position: document.overlays.watermark.anchor,
      color: document.overlays.watermark.color,
      repeat: document.overlays.watermark.repeat,
      opacity: document.overlays.watermark.opacity,
      size: document.overlays.watermark.fontSize,
    }));
    setExportFormat(
      isExportFormat(restoredExport?.format)
        ? restoredExport.format
        : "image/jpeg"
    );
    setExportQuality(
      typeof restoredExport?.quality === "number"
        ? Math.min(100, Math.max(10, restoredExport.quality * 100))
        : 90
    );
    setExportScale(
      typeof restoredExport?.scale === "number" ? restoredExport.scale : 1
    );
    const profile = restoredExport?.colorProfile;
    setExportProfile(isDesktopApp() && navigator.platform.startsWith("Mac") && (profile === "pq" || profile === "p3") ? profile : "srgb");
    setActiveExportRecipeId(isExportRecipeId(restoredExport?.id) ? restoredExport.id : null);
    setCompositionGuide("off");
    const hydrateSavedSettings = (saved: SerializableEditorSettings): EditorSettings => ({
      ...hydrateEditorSettings(saved),
      lutTexture: restoredSettings.lutTexture,
      compareTexture: null,
    });
    // Consecutive grade changes share one serialized lettering snapshot.
    let overlays: OverlaySnapshot | undefined;
    const restoredHistory = document.history.map(entry => {
      overlays = entry.overlays ?? overlays;
      return {...entry,overlays,settings:hydrateSavedSettings(entry.settings)};
    });
    const restoredCopies = document.virtualCopies.map((copy) => ({
      ...copy,
      settings: hydrateSavedSettings(copy.settings),
    }));
    setActiveVirtualCopyId(document.activeVirtualCopyId);
    setSettingsSnapshots(restoredCopies);
    setDiffVirtualCopyId(null);
    setHistoryState(restoredHistory.length > 0
      ? { entries: restoredHistory, index: Math.min(document.historyIndex, restoredHistory.length - 1) }
      : { entries: [createHistoryState(restoredSettings, "Restore Silvergrain Project")], index: 0 });
  }, [hydratePortableAssets, endDocumentInteraction, setSettings, setHistoryState]);

  const restoringProject = useRef<AbortController | null>(null);
  const restoreProjectSession = useCallback(async <T extends { document: IntaglioDocumentV2; runtime: RuntimeAssetStore },>(
    read: () => Promise<T>,
  ) => {
    // Claim the open before verification. An edit or a later import can
    // supersede a slow archive read as well as the RAW decode itself.
    rawAbortRef.current?.abort();
    const controller = new AbortController();
    rawAbortRef.current = controller;
    restoringProject.current = controller;
    setRawProgress(null);
    let incoming: T | undefined;
    try {
      incoming = await read();
      controller.signal.throwIfAborted();
      await applyProjectSession(incoming.document, incoming.runtime, controller.signal);
      return incoming;
    } catch (error) {
      const runtime = incoming?.runtime;
      if (runtime && runtimeAssetsRef.current !== runtime && runtime.sourceUrl?.startsWith("blob:")) URL.revokeObjectURL(runtime.sourceUrl);
      controller.signal.throwIfAborted();
      throw error;
    } finally {
      if (restoringProject.current === controller) restoringProject.current = null;
      if (rawAbortRef.current === controller) {
        rawAbortRef.current = null;
        setRawProgress(null);
      }
    }
  }, [applyProjectSession]);

  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  useEffect(() => {
    if (!imageSrc) void listDrafts().then(setDrafts).catch(() => setDraftStatus("Device storage unavailable"));
  }, [imageSrc]);

  useEffect(() => {
    if (!imageSrc || !imageInfo) return;
    const runtime = runtimeAssetsRef.current;
    restoringProject.current?.abort();
    const tick = (pendingEdits.current.get(runtime) ?? 0) + 1;
    pendingEdits.current.set(runtime, tick);
    setDraftStatus("Saving edit…");
    // Coalesce work behind a running checkpoint. Never publish stale assets
    // under another photo, or a partial checkpoint after a quota failure.
    writes.current = writes.current.then(async () => {
      if (pendingEdits.current.get(runtime) !== tick) return;
      const { snapshot, runtime: media } = await captureProject(runtime);
      const key = draftKeys.current.get(runtime) ?? { id: crypto.randomUUID(), revision: 0 };
      const next = await saveDraft(key, snapshot, media);
      draftKeys.current.set(runtime, next);
      failedDrafts.current.delete(runtime);
      if (runtimeAssetsRef.current === runtime && pendingEdits.current.get(runtime) === tick) {
        setDraftStatus("Saved on this device");
      }
    }).catch(() => {
      failedDrafts.current.add(runtime);
      if (runtimeAssetsRef.current === runtime) setDraftStatus("Local save failed — use Save as Project");
    });
  }, [captureProject, imageSrc, imageInfo]);

  useEffect(() => {
    if (!imageSrc || isDesktopApp() || !draftStatus.startsWith("Local save failed")) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draftStatus, imageSrc]);

  const resumeDraft = async (id: string) => {
    if (resuming) return;
    setResuming(true);
    try {
      const { draft } = await restoreProjectSession(async () => {
        const { draft, runtime } = await readDraft(id);
        draftKeys.current.set(runtime, { id, revision: draft.revision });
        return { draft, runtime, document: draft.document };
      });
      setTextOverlay(draft.textOverlay);
      setWatermark(draft.watermark);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) void showError(error instanceof Error ? error.message : "Could not resume this edit.");
    } finally { setResuming(false); }
  };

  const forgetDraft = async (key: DraftSummary) => {
    if (!await askConfirm("Discard the local edit of " + key.name + "? Your original and saved project files are kept.")) return;
    try { await discardDraft(key); setDrafts(await listDrafts()); }
    catch (error) { void showError(error instanceof Error ? error.message : "Could not discard the edit."); }
  };

  const openProjectFile = useCallback(async (file: File) => {
    try {
      if (!isArchiveFilename(file.name)) throw new Error(`Choose a V2 project file (.${FORMAT.archiveExtension}, .etch or .intaglio).`);
      await restoreProjectSession(async () => {
        const { manifest, runtime } = await openIntaglioContainer(file);
        if (manifest.kind !== "project") throw new Error(`Choose a .${FORMAT.archiveExtension} project file.`);
        return { document: manifest.document, runtime };
      });
      playEditorSound("load");
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
      console.error("Failed to restore Silvergrain Project:", error);
      await showError("Invalid or unsupported Silvergrain project file.");
      return false;
    }
  }, [restoreProjectSession]);

  const receiveProject = useProjectLaunch(Boolean(imageSrc), openProjectFile, async () => {
    const runtime = runtimeAssetsRef.current;
    // A further edit can enqueue a new checkpoint while the first is in flight.
    for (;;) {
      const checkpoint = writes.current;
      await checkpoint;
      if (runtimeAssetsRef.current !== runtime) return false;
      if (checkpoint !== writes.current) continue;
      const revision = pendingEdits.current.get(runtime);
      if (!failedDrafts.current.has(runtime) || (revision !== undefined && manualCopies.current.get(runtime) === revision)) return true;
      if (revision === undefined || offeredDownloads.current.get(runtime) !== revision) return false;
      if (!await askConfirm("Local save failed. Did you check that the latest .silvergrain file finished downloading? Only continue if you have a copy.")) return false;
      if (checkpoint === writes.current && runtimeAssetsRef.current === runtime) return true;
    }
  }, isExportModalOpen || isBatchExportOpen);

  const openProjectPicker = useCallback(() => {
    if (isDesktopApp()) {
      void pickDesktopFile("project").catch((error) => void showError(error instanceof Error ? error.message : "Could not open the project."));
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ARCHIVE_FILE_ACCEPT;
    input.onchange = (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) receiveProject(async () => file);
    };
    input.click();
  }, [receiveProject]);

  /** Applies a saved look (.slvr) to the open photo. */
  const openRecipePicker = useCallback(() => {
    if (isDesktopApp()) {
      void pickDesktopFile("look").catch((error) => void showError(error instanceof Error ? error.message : "Could not open the look."));
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = RECIPE_FILE_ACCEPT;
    input.onchange = (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) void applyRecipeFile(file);
    };
    input.click();
  }, [applyRecipeFile]);

  /** Drag and drop: projects restore, anything else opens as a photo. */
  // One entry point for files dropped on the window or opened from Finder.
  const openDroppedFile = useCallback((file: File) => {
    if (isArchiveFilename(file.name)) receiveProject(async () => file);
    else if (isRecipeFilename(file.name)) {
      if (imageSrc) void applyRecipeFile(file);
      else void showError(`Open a photo first, then open “${file.name}” to apply this look.`);
    } else return loadImageFile(file);
  }, [receiveProject, loadImageFile, imageSrc, applyRecipeFile]);

  const handleCreateVirtualCopy = (requestedName?: string) => {
    const name = requestedName?.trim() || `Version ${settingsSnapshots.length + 1}`;

    const nextCopy: VirtualCopy = {
      id: createLocalId(),
      name,
      settings: cloneSettingsForHistory(settings),
      timestamp: Date.now(),
    };

    setSettingsSnapshots((prev) => [...prev, nextCopy]);
    setActiveVirtualCopyId(nextCopy.id);
    addToHistory(settings, `Create Virtual Copy: ${name}`);
  };

  const handleRestoreVirtualCopy = (id: string) => {
    const copy = settingsSnapshots.find((item) => item.id === id);
    if (!copy) return;

    setSettings((prev) => ({
      ...prev,
      ...copy.settings,
      lutTexture: prev.lutTexture,
      compareTexture: prev.compareTexture,
    }));
    setActiveVirtualCopyId(copy.id);
    addToHistory(copy.settings, `Restore Virtual Copy: ${copy.name}`);
  };

  const handleDeleteVirtualCopy = (id: string) => {
    setSettingsSnapshots((prev) => prev.filter((copy) => copy.id !== id));
    setActiveVirtualCopyId((prev) => (prev === id ? null : prev));
    setDiffVirtualCopyId((prev) => (prev === id ? null : prev));
  };

  const handleTakeSnapshot = async () => {
    if (!imageSrc) return;
    const assets = runtimeAssetsRef.current;
    try {
      // Render the edit in document coordinates, independent of viewport zoom,
      // dividers, clipping alerts, and mask overlays.
      let blob = await nativeSnapshotProvider.current?.().catch((error) => {
        console.warn("Could not capture the Metal edit", error);
        return null;
      });
      if (runtimeAssetsRef.current !== assets) return;
      if (!blob) {
        const texture = await loadExportSource(imageSrc, rawSource, imageInfo);
        const renderer = new ExportEngine();
        try {
          const sourceSize = dimensionsFromRenderInput(texture);
          const { width, height } = cropSize(sourceSize.width, sourceSize.height, settings.crop);
          const scale = Math.min(1, 2048 / Math.max(width, height));
          blob = await renderer.exportImage(texture, settings, { gradeGraph, scale, format: "image/webp", quality: 0.85 });
        } finally {
          renderer.dispose();
          texture.dispose();
        }
      }
      const sha256 = await sha256Hex(blob);
      const id = `comparison-${sha256.slice(0, 16)}`;
      if (runtimeAssetsRef.current !== assets || assets.comparisonFiles.has(id)) return;
      const createdAt = new Date().toISOString();
      const asset: AssetReference = {
        id,
        kind: "comparison",
        sha256,
        path: `assets/comparisons/${sha256}.webp`,
        mimeType: blob.type,
        byteLength: blob.size,
        originalName: `snapshot-${createdAt}.webp`,
        createdAt,
      };
      assets.comparisonFiles.set(id, blob);
      setDocumentAssets((current) => [...current, asset]);
      const url = URL.createObjectURL(blob);
      setSnapshots((prev) => [...prev, { id, url, date: Date.parse(createdAt) }]);
    } catch (error) {
      if (runtimeAssetsRef.current === assets) {
        void showError(error instanceof Error ? `Snapshot failed: ${error.message}` : "Snapshot failed.");
      }
    }
  };

  const handleCompareSnapshot = (url: string) => {
    const request = ++comparisonRequest.current;
    const assets = runtimeAssetsRef.current;
    new THREE.TextureLoader().load(url, (tex) => {
      if (comparisonRequest.current !== request || runtimeAssetsRef.current !== assets) {
        tex.dispose();
        return;
      }
      markPhotoTexture(tex);
      setSettings((prev) => {
        prev.compareTexture?.dispose();
        return {
          ...prev,
          compareTexture: tex,
          compareEnabled: true,
          wiperActive: true,
        };
      });
    });
  };

  const handleDeleteSnapshot = (id: string) => {
    comparisonRequest.current += 1;
    setSnapshots((current) => {
      const removed = current.find((snapshot) => snapshot.id === id);
      if (removed) URL.revokeObjectURL(removed.url);
      return current.filter((snapshot) => snapshot.id !== id);
    });
    runtimeAssetsRef.current.comparisonFiles.delete(id);
    setDocumentAssets((current) => current.filter((asset) => asset.id !== id));
    setSettings((current) => {
      current.compareTexture?.dispose();
      return {
        ...current,
        compareTexture: null,
        compareEnabled: false,
        wiperActive: false,
      };
    });
  };

  // Both the one-click command and the optional inspection view consume the
  // same immutable file. An inspection never triggers a second encode on Save.
  const renderExportFile = async (maxEdge?: number, signal?: AbortSignal) => {
    if (!imageSrc) throw new Error("Open a photograph first.");
    if (rawProgress || (rawDevelop.enabled && !rawSource)) throw new Error("Wait for RAW development to finish.");
    signal?.throwIfAborted();
    const texture = await loadExportSource(imageSrc, rawSource, imageInfo);
    const engine = new ExportEngine();
    try {
      const source = dimensionsFromRenderInput(texture);
      const size = cropSize(source.width, source.height, settings.crop);
      const scale = maxEdge ? Math.min(1, maxEdge / Math.max(size.width, size.height)) : exportScale;
      const profile = exportFormat === "image/png" ? exportProfile : "srgb";
      let renderer = "";
      const blob = await engine.exportImage(texture, settings, {
        gradeGraph, format: exportFormat, profile, quality: exportQuality / 100, scale,
        overlays: { text: textOverlay, watermark }, signal, onRenderer: name => { renderer = name; },
      });
      signal?.throwIfAborted();
      const ext = exportFormat.split("/")[1] || "jpeg";
      const filename = `${toFileStem(imageName)}_${activeExportRecipeId ?? "custom"}_${createTimestampSlug()}.${ext}`;
      return { blob, filename, renderer, profile };
    } finally { engine.dispose(); texture.dispose(); }
  };

  const handleExport = async (maxEdge?: number) => {
    if (!imageSrc) return;
    try {
      const { blob, filename } = await renderExportFile(maxEdge);
      const saved = await saveFile(blob, filename);
      // Cancelling the Save sheet keeps the export settings open.
      if (saved) {
        setIsExportModalOpen(false);
        celebrate(blob, filename);
      }
    } catch (error) {
      console.error("Failed to export via GPU RenderGraph:", error);
      void showError(error instanceof Error ? `Export failed: ${error.message}` : "Export failed.");
    }
  };

  const handleCarouselExport = async () => {
    if (!imageSrc) return;
    try {
      const texture = await loadExportSource(imageSrc, rawSource, imageInfo);
      const exportEngine = new ExportEngine();
      const format = exportFormat as 'image/jpeg' | 'image/png' | 'image/webp';
      const baseOpts = { format, quality: exportQuality / 100, scale: exportScale, overlays: { text: textOverlay, watermark } };

      let beforeBlob: Blob;
      let afterBlob: Blob;
      try {
        // 1. Before Slide (Original)
        const { DEFAULT_SETTINGS } = await import('../pageTypes');
        beforeBlob = await exportEngine.exportImage(texture, {
          ...DEFAULT_SETTINGS, crop: settings.crop, rotate: settings.rotate, zoom: settings.zoom,
          keystoneH: settings.keystoneH, keystoneV: settings.keystoneV,
          lensDistortion: settings.lensDistortion, anamorphicDistortion: settings.anamorphicDistortion,
        }, { ...baseOpts, overlays: undefined });

        // 2. Final Edit Slide
        afterBlob = await exportEngine.exportImage(texture, settings, { ...baseOpts, gradeGraph });

      } finally {
        exportEngine.dispose();
        texture.dispose();
      }

      const beforeImg = new Image();
      const afterImg = new Image();
      beforeImg.src = URL.createObjectURL(beforeBlob);
      afterImg.src = URL.createObjectURL(afterBlob);
      const canvas = document.createElement("canvas");
      let sheet: Blob;
      try {
        await Promise.all([beforeImg.decode(), afterImg.decode()]);
        const padding = 60;
        const textHeight = 160;
        // Side by side layout
        canvas.width = beforeImg.width * 2 + padding * 3;
        canvas.height = beforeImg.height + padding * 2 + textHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error("Cannot allocate the contact sheet. Choose a smaller scale.");
        // Fill background
        ctx.fillStyle = '#0f0f11';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Draw images
        ctx.drawImage(beforeImg, padding, padding);
        ctx.drawImage(afterImg, beforeImg.width + padding * 2, padding);

        // Draw text
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 48px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('BEFORE', padding + beforeImg.width / 2, padding + beforeImg.height + 80);
        ctx.fillText('AFTER', beforeImg.width + padding * 2 + afterImg.width / 2, padding + afterImg.height + 80);
        
        ctx.fillStyle = '#888888';
        ctx.font = '32px monospace';
        const recipeName = activeExportRecipeId || settings.appliedRecipeId || 'Custom';
        const specs = `Recipe: ${recipeName}  |  Contrast: ${(settings.contrast || 0).toFixed(2)}  |  Bloom: ${(settings.bloom || 0).toFixed(2)}  |  Halation: ${(settings.halation || 0).toFixed(2)}`;
        ctx.fillText(specs, canvas.width / 2, canvas.height - 40);

        sheet = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
          blob => blob?.type === format ? resolve(blob) : reject(new Error("Cannot encode the contact sheet. Choose a smaller scale.")),
          format, exportQuality / 100
        ));
      } finally {
        canvas.width = canvas.height = 1;
        URL.revokeObjectURL(beforeImg.src);
        URL.revokeObjectURL(afterImg.src);
      }
      const { createFileZip } = await import("../../lib/batchExport");
      const ext = format === "image/jpeg" ? "jpg" : format.split("/")[1];
      const zip = await createFileZip(new Map([
        ["01-before." + ext, beforeBlob], ["02-after." + ext, afterBlob], ["03-contact-sheet." + ext, sheet],
      ]));
      if (await saveFile(zip, toFileStem(imageName) + "_carousel_" + createTimestampSlug() + ".zip")) {
        setIsExportModalOpen(false);
      }
    } catch (error) {
      console.error("Failed to export carousel:", error);
      void showError(error instanceof Error ? `Carousel export failed: ${error.message}` : "Carousel export failed.");
    }
  };

  const appCommands: AppCommand[] = [
    {
      id: "open-image",
      title: "Open Photograph",
      section: "Import",
      shortcut: "Ctrl+O",
      keywords: ["upload", "import", "photo"],
      run: openImagePicker,
    },
    {
      id: "load-project-session",
      title: "Open Silvergrain Project",
      section: "Project",
      keywords: ["restore", "session", "archive", FORMAT.archiveExtension, ...FORMAT.legacyArchiveExtensions],
      run: openProjectPicker,
    },
    {
      id: "save-project-session",
      title: "Save as Project…",
      section: "Project",
      shortcut: "Ctrl+S",
      disabled: !imageSrc,
      keywords: ["project", "session", "archive", FORMAT.archiveExtension, ...FORMAT.legacyArchiveExtensions],
      run: handleSaveProjectSession,
    },
    {
      id: "create-virtual-copy",
      title: "Create Virtual Copy",
      section: "Workflow",
      disabled: !imageSrc,
      keywords: ["version", "copy", "look"],
      run: () => handleCreateVirtualCopy(),
    },
    {
      id: "export-image",
      title: "Export Image",
      section: "Delivery",
      shortcut: "Ctrl+E",
      disabled: !imageSrc,
      keywords: ["download", "save", "render"],
      run: () => setIsExportModalOpen(true),
    },
    {
      id: "batch-export",
      title: "Open Local Batch Export",
      section: "Delivery",
      keywords: ["batch", "zip", "multiple", "local"],
      run: () => setIsBatchExportOpen(true),
    },
    ...EXPORT_RECIPES.map((recipe) => ({
      id: `export-recipe-${recipe.id}`,
      title: `Use Export Recipe: ${recipe.name}`,
      section: "Delivery",
      disabled: !imageSrc,
      keywords: ["export", "recipe", recipe.name],
      run: () => {
        applyExportRecipe(recipe);
        setIsExportModalOpen(true);
      },
    })),
    ...PERFORMANCE_MODES.map((mode) => ({
      id: `performance-${mode.id}`,
      title: `Set Performance Mode: ${mode.label}`,
      section: "Workspace",
      keywords: ["gpu", "quality", "performance", mode.label],
      run: () => setPerformanceMode(mode.id),
    })),
    ...COMPOSITION_GUIDES.map((guide) => ({
      id: `composition-guide-${guide.id}`,
      title: `Composition Guide: ${guide.label}`,
      section: "Workspace",
      disabled: !imageSrc && guide.id !== "off",
      keywords: ["crop", "guide", "composition", guide.label],
      run: () => setCompositionGuide(guide.id),
    })),
    {
      id: "create-preset",
      title: `Save look as .${FORMAT.recipeExtension}…`,
      section: "Recipes",
      disabled: !imageSrc,
      keywords: ["look", "recipe", "save"],
      run: () => setIsPresetModalOpen(true),
    },
    {
      id: "apply-look",
      title: `Apply .${FORMAT.recipeExtension} look…`,
      section: "Looks",
      disabled: !imageSrc,
      keywords: ["recipe", FORMAT.recipeExtension, ...FORMAT.legacyRecipeExtensions, "preset", "style", "open"],
      run: openRecipePicker,
    },
    {
      id: "copy-settings",
      title: "Copy Edit Settings",
      section: "Recipes",
      shortcut: "Ctrl+Shift+C",
      disabled: !imageSrc,
      keywords: ["recipe", "copy"],
      run: handleCopySettings,
    },
    {
      id: "paste-settings",
      title: "Paste Edit Settings",
      section: "Recipes",
      shortcut: "Ctrl+Shift+V",
      disabled: !imageSrc && !clipboard,
      keywords: ["recipe", "paste"],
      run: handlePasteSettings,
    },
    {
      id: "open-reference",
      title: "Open Reference Viewer",
      section: "Workflow",
      disabled: !imageSrc,
      keywords: ["reference", "palette"],
      run: () => setIsReferenceOpen(true),
    },
    {
      id: "open-lut-creator",
      title: "Open 3D LUT Creator",
      section: "Color",
      disabled: !imageSrc,
      keywords: ["lut", "cube", "profile"],
      run: () => setIsLUTCreatorOpen(true),
    },
    ...(Object.keys(photoTools) as PhotoTool[]).map((key): AppCommand => ({
      id: "photo-" + key,
      title: photoTools[key],
      section: "Photo tools",
      disabled: !imageSrc,
      keywords: {
        heal: ["repair", "remove", "clone", "stamp", "retouch"],
        separate: ["texture", "retouch", "smooth"],
        blur: ["aperture", "portrait", "bokeh", "focus distance"],
        perspective: ["straighten", "geometry", "guides", "keystone"],
        negative: ["invert", "scan", "film base"],
        merge: ["HDR", "bracket", "exposure merging"],
        stack: ["focus stacking", "macro"],
      }[key],
      run: () => setPhotoTool(key),
    })),
    {
      id: "show-shortcuts",
      title: "Show Shortcuts",
      section: "Help",
      shortcut: "/",
      keywords: ["keyboard", "hotkeys"],
      run: () => setIsShortcutHelpOpen(true),
    },
  ];

  useEffect(() => {
    const handleGlobalShortcuts = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;

      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setIsCommandBarOpen(true);
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "o") {
        event.preventDefault();
        if (event.shiftKey) {
          openProjectPicker();
        } else {
          openImagePicker();
        }
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "s" && imageSrc) {
        event.preventDefault();
        handleSaveProjectSession();
        return;
      }

      if ((event.metaKey || event.ctrlKey) && key === "e" && imageSrc) {
        event.preventDefault();
        setIsExportModalOpen(true);
        return;
      }

      if (!isTyping && event.key === "/") {
        event.preventDefault();
        setIsShortcutHelpOpen(true);
        return;
      }

    };

    window.addEventListener("keydown", handleGlobalShortcuts);
    return () => window.removeEventListener("keydown", handleGlobalShortcuts);
  }, [
    imageSrc,
    handleSaveProjectSession,
    isCommandBarOpen,
    isShortcutHelpOpen,
    openImagePicker,
    openProjectPicker,
    setIsFocusMode,
  ]);

  // Full-page Start Screen when no image is loaded

  const editorState = {
    settings, setSettings,
    drafts, draftStatus, resumeDraft, forgetDraft, resuming,
    textOverlay, setTextOverlay:editText, deleteTitleLayer,
    assetMetadata, setAssetMetadata,
    watermark, setWatermark:editWatermark,
    clipboard, setClipboard,
    imageSrc, setImageSrc,
    imageName, setImageName, recipeBox, setRecipeBox,
    imageInfo, setImageInfo,
    documentAssets, setDocumentAssets, importSecondExposure,
    histogram, setHistogram,
    sourceCameraMetadata,
    activeTab, setActiveTab,
    handleTabChange,
    handleTutorialClose,
    showTutorial,
    history,
    historyIndex,
    snapshots, setSnapshots,
    settingsSnapshots, setSettingsSnapshots,
    activeVirtualCopyId, setActiveVirtualCopyId,
    diffVirtualCopyId, setDiffVirtualCopyId,
    seenTutorials, setSeenTutorials,
    activeTutorial, setActiveTutorial,
    isMobileMenuOpen, setIsMobileMenuOpen,
    isLeftSidebarOpen, setIsLeftSidebarOpen,
    isRightSidebarOpen, setIsRightSidebarOpen,
    isLookIntensityOpen, setIsLookIntensityOpen,
    isFocusMode, setIsFocusMode,
    isHistogramHelpOpen, setIsHistogramHelpOpen,
    isExportModalOpen, setIsExportModalOpen,
    showMobileWarning, setShowMobileWarning,
    isPresetsBarOpen, setIsPresetsBarOpen,
    isMobileControlsExpanded, setIsMobileControlsExpanded,
    isPresetModalOpen, setIsPresetModalOpen,
    isReferenceOpen, setIsReferenceOpen,
    isLUTCreatorOpen, setIsLUTCreatorOpen,
    isProofSheetOpen, setIsProofSheetOpen,
    isBatchExportOpen, setIsBatchExportOpen,
    activePlateId, setActivePlateId,
    roiMode, setRoiMode,
    sourceROI, setSourceROI,
    matchROI, setMatchROI,
    brushSize, setBrushSize,
    brushFeather, setBrushFeather,
    brushErasing, setBrushErasing,
    sourceFile,
    gradeGraph, setGradeGraph,
    rawDevelop, rawProgress, redevelopRaw,
    rawSource,
    nativeSnapshotProvider,
    cancelRawDecode: () => rawAbortRef.current?.abort(),
    updateSetting,
    updateSettings,
    commitSettings,
    updatePlateParams,
    handleUndo,
    handleRedo,
    gridOverlayMode, setGridOverlayMode,
    isAnalysisOpen,
    setIsAnalysisOpen,
    addToHistory,
    handleSaveProjectSession,
    handleSaveRecipe,
    openImagePicker,
    openProjectPicker,
    openRecipePicker,
    openDroppedFile,
    isCommandBarOpen, setIsCommandBarOpen, photoTool, setPhotoTool, photoSessions, setPhotoSessions,
    isShortcutHelpOpen, setIsShortcutHelpOpen,
    handleCommand,
    compositionGuide, setCompositionGuide,
    performanceMode, setPerformanceMode,
    imageBounds, setImageBounds,
    handleUpload,
    handlePaletteHeist,
    handleLutUpload,
    handleApplyGeneratedLut,
    handleFontUpload,
    handleExport, renderExportFile,
    handleCarouselExport,
    handleCompareSnapshot,
    handleDeleteSnapshot,
    handleDeleteVirtualCopy,
    handleTakeSnapshot,
    handleRestoreVirtualCopy,
    handleJumpToHistory,
    handleClearHistory,
    handleLoadPreset,
    handleApplyRecipe,
    fileInputRef,
    lutInputRef,
    appCommands,
    compareEnabled,
    compareSplit,
    setCompareSplit, setCompareEnabled,
    exportSafetyWarnings,
    activeCurveChannel,
    setActiveCurveChannel,
    editDiffs,
    referenceImageUrl,
    setReferenceImageUrl,
    handleCreateVirtualCopy,
    handleCopySettings,
    handlePasteSettings,
    applyExportRecipe,
    applyExportDefaults,
    activeExportRecipeId,
    setActiveExportRecipeId,
    setExportFormat,
    exportFormat,
    exportProfile, setExportProfile,
    exportQuality,
    setExportQuality,
    setExportScale,
    exportScale,
    diffVirtualCopy
  };

  return editorState;
}

export type EditorContextValue = ReturnType<typeof useEditorStateController>;
export const EditorContext = createContext<EditorContextValue | null>(null);

export function EditorProvider({ children }: { children: React.ReactNode }) {
  const value = useEditorStateController();
  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export const useEditorState = (): EditorContextValue => {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditorState must be used inside EditorProvider.");
  return value;
};
