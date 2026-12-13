"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { GuideState } from "../guide/EditorGuide";
import { AnimatePresence, motion } from "framer-motion";
import { EditorProvider, useEditorState } from "./hooks/useEditorState";
import StartScreen from "../components/StartScreen";
import MobileLimitationModal from "../components/MobileLimitationModal";
import { CommandBar, ShortcutHelp } from "../components/CommandBar";
import { DEFAULT_SETTINGS, DEFAULT_ASSET_METADATA } from "./pageTypes";
import { ExportModal } from "./components/ExportModal";
import { ProofSheetModal } from "./components/ProofSheetModal";
import { BatchExportModal } from "./components/BatchExportModal";
import { ShellProvider, useShell } from "./shell/useShell";
import { useShellShortcuts } from "./shell/useShellShortcuts";
import { useShellCommands } from "./shell/useShellCommands";
import { useDesktopBridge } from "./shell/useDesktopBridge";
import { TopBar } from "./shell/TopBar";
import { PhotoCanvas } from "./shell/PhotoCanvas";
import type { PhotoDestination } from "./shell/EffectsTab";
import { useSwitchRightMode } from "./shell/useSwitchRightMode";
import { LeftPanel, RightPanel } from "./shell/SidePanels";
import { EditorModals } from "./shell/EditorModals";
import { useNativeViewportBenchmark } from "./render/nativeViewportBenchmark";
import { isDesktopApp } from "../lib/platform";
import { FloatingHistogram } from "./develop/FloatingHistogram";
import type { DevelopSectionFocus } from "./develop/DevelopPanel";
import { createDefaultGradeGraph } from "../lib/gradeGraph";
import { moveGradeNode } from "./render/compileGradeGraph";
import { StudioPanel, type StudioTool } from "./studio/StudioPanel";
import { StudioGuide } from "./studio/StudioGuide";
import { FirstLight, type IntroExit } from "./onboarding/FirstLight";
import { clearPhraseFromLocation, forgetPhrase, pendingPhrase, phraseFromLocation, rememberPhrase } from "./onboarding/keepsake";
import { VideoExportModal } from "./components/VideoExportModal";

const EditorGuide = dynamic(() => import("../guide/EditorGuide"), { ssr: false });

const STUDIO_ENABLED = process.env.NEXT_PUBLIC_ETCH_TARGET === "desktop";
const INTRO_KEY = "silvergrain:first-light:1";


function EditorLayout() {
  const {
    drafts, resumeDraft, forgetDraft, resuming, showMobileWarning, setShowMobileWarning, imageSrc, setImageSrc, openImagePicker, openProjectPicker, openDroppedFile, setSettings,
    setImageName, setImageInfo, setAssetMetadata, isCommandBarOpen, setIsCommandBarOpen, appCommands, isShortcutHelpOpen, updateSettings, setIsExportModalOpen,
    setIsShortcutHelpOpen, handleUndo, handleRedo, setActivePlateId, setGradeGraph,
  } = useEditorState();
  const shell = useShell();
  useNativeViewportBenchmark(imageSrc, setSettings, (brightness) => updateSettings({ brightness }, "Exposure"), () => {
    setActivePlateId("lift");
    shell.setRightMode("masks");
    shell.setShowMaskOverlay(true);
  }, () => setGradeGraph(moveGradeNode(createDefaultGradeGraph(), "curve", 1)));
  const [studioTool, setStudioTool] = React.useState<StudioTool>("motion");
  const [guide, setGuide] = React.useState<StudioTool | null>(null);
  const [intro, setIntro] = React.useState(false);
  const [introPhrase, setIntroPhrase] = React.useState<string | null>(null);
  const [developFocus, setDevelopFocus] = React.useState<DevelopSectionFocus>();
  const clearDevelopFocus = React.useCallback(() => setDevelopFocus(undefined), []);
  React.useEffect(() => {
    const openLinkedIntro = () => {
      const linked = phraseFromLocation();
      if (linked !== null) { rememberPhrase(linked); clearPhraseFromLocation(); }
      const phrase = linked ?? pendingPhrase();
      if (phrase === null) return false;
      setIntroPhrase(phrase);
      setIntro(true);
      return true;
    };
    if (!openLinkedIntro() && !window.location.search) {
      try { if (!localStorage.getItem(INTRO_KEY)) setIntro(true); } catch { setIntro(true); }
    }
    window.addEventListener("hashchange", openLinkedIntro);
    return () => window.removeEventListener("hashchange", openLinkedIntro);
  }, []);
  const closeIntro = () => {
    setIntro(false);
    setIntroPhrase(null);
    forgetPhrase();
    try { localStorage.setItem(INTRO_KEY, "1"); } catch { /* Storage can be disabled. */ }
  };
  const openStudio = (tool = studioTool) => {
    if (!imageSrc) { setIntro(true); return; }
    setStudioTool(tool);
    shell.setPreview(null);
    shell.setPanelsHidden(false);
    shell.setLeftTab("studio");
    shell.setLeftOpen(true);
  };
  const [reader, setReader] = React.useState<GuideState | null>(null);
  const showReader = () => setReader({ id: reader?.id ?? "first-edit", pinned: false });
  const changeMode = useSwitchRightMode();
  const openPhotoDestination = (destination: PhotoDestination) => {
    shell.setPanelsHidden(false);
    shell.setPreview(null);
    if (destination === "exposure") return openStudio("exposure");
    if (destination === "film") {
      shell.setLeftTab("looks");
      shell.setLeftOpen(true);
      return;
    }
    shell.setLeftOpen(false);
    if (destination === "halation") setDevelopFocus("effects");
    changeMode(destination === "text" ? "text" : "develop");
  };
  const commands = [...appCommands, {
    id: "double-exposure", title: "Double Exposure", section: "Looks", disabled: !imageSrc,
    keywords: ["blend", "second photo", "overlay"], run: () => openPhotoDestination("exposure"),
  }, {
    id: "lens-halation", title: "Halation and Bloom", section: "Develop", disabled: !imageSrc,
    keywords: ["light", "optics"], run: () => openPhotoDestination("halation"),
  }, {
    id: "silvergrain-guide", title: "Silvergrain guide", section: "Help", keywords: ["tutorials", "docs", "learn", "practice"], run: showReader,
  }, ...useShellCommands(STUDIO_ENABLED ? {
    open: () => openStudio(), intro: () => setIntro(true), guide: () => setGuide(studioTool),
  } : undefined)];
  useShellShortcuts(Boolean(imageSrc) && !isCommandBarOpen && !isShortcutHelpOpen && !intro && !guide && (!reader || reader.pinned));
  const browsingEffects = shell.leftOpen && shell.leftTab === "effects" && !shell.panelsHidden;
  useDesktopBridge({
    commands,
    openFile: (file) => { void openDroppedFile(file); },
    undo: handleUndo,
    redo: handleRedo,
    openCommandBar: () => setIsCommandBarOpen(true),
  });

  const openSample = React.useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setImageSrc("/demo.jpg");
    setImageName("Demo Sample");
    setImageInfo({ width: 2000, height: 2500, fileType: "image/jpeg" });
    setAssetMetadata(DEFAULT_ASSET_METADATA);
  }, [setSettings, setImageSrc, setImageName, setImageInfo, setAssetMetadata]);

  // /editor?sample=1 (from the landing page) opens straight into the sample.
  const sampleRequested = React.useRef(false);
  React.useEffect(() => {
    if (sampleRequested.current || imageSrc) return;
    sampleRequested.current = true;
    const query = new URLSearchParams(window.location.search);
    const profile = query.get("etchViewportBench");
    if (isDesktopApp() && (profile === "large" || profile === "large-custom")) {
      setImageSrc(profile === "large" ? "/parity/viewport-bench-24mp.jpg" : "/parity/viewport-bench-24mp-p3.jpg");
      setImageName("Viewport benchmark");
      setImageInfo({ width: 4382, height: 5477, fileType: "image/jpeg" });
    } else if (query.has("sample")) {
      openSample();
      const url = new URL(window.location.href);
      url.searchParams.delete("sample");
      const lesson = query.get("lesson");
      if (lesson) setReader({ id: lesson, pinned: true });
      url.searchParams.delete("lesson");
      window.history.replaceState(window.history.state, "", url);
    }
  }, [imageSrc, openSample, setImageInfo, setImageName, setImageSrc]);

  return (
    <>
      {intro && <FirstLight studio={STUDIO_ENABLED} linkPhrase={introPhrase} exit={(choice: IntroExit) => {
        closeIntro();
        if (choice.kind === "close") return;
        if (choice.kind === "open") { openImagePicker(); return; }
        if (!imageSrc) openSample();
        shell.setPanelsHidden(false);
        switch (choice.destination) {
          case "studio": shell.setLeftTab("studio"); shell.setLeftOpen(true); break;
          case "looks": shell.setLeftTab("looks"); shell.setLeftOpen(true); break;
          case "effects": shell.setLeftTab("effects"); shell.setLeftOpen(true); break;
          case "masks": shell.setRightMode("masks"); break;
          case "grade": shell.setRightMode("grade"); break;
          case "export": setIsExportModalOpen(true); break;
          case "develop":
          case "color":
          case "optics":
          case "geometry":
            setDevelopFocus(({ develop: "basic", color: "mixer", optics: "effects", geometry: "geometry" } as const)[choice.destination]);
            shell.setLeftOpen(false);
            shell.setRightMode("develop");
            break;
          default: shell.setRightMode("develop");
        }
      }} />}
      {guide && <StudioGuide tool={guide} setTool={setGuide} close={() => setGuide(null)} />}
      {!imageSrc ? (
      <main className="flex min-h-[100dvh] w-screen">
        <StartScreen
          recovery={drafts.length > 0 && <section className="mt-3 max-h-40 overflow-auto" aria-label="Recoverable edits">
            {drafts.map(draft => <div key={draft.id} className="flex items-center gap-2 py-1">
              <button type="button" disabled={resuming} onClick={() => void resumeDraft(draft.id)}
                className="ui-focus min-w-0 flex-1 truncate rounded-lg bg-white/10 px-3 py-2 text-left text-sm">
                Continue editing · {draft.name}
              </button>
              <button type="button" disabled={resuming} aria-label={"Discard local edit of " + draft.name}
                onClick={() => void forgetDraft(draft)} className="ui-focus rounded p-2 text-xs">Discard</button>
            </div>)}
          </section>}
          onOpenImage={openImagePicker}
          onOpenArchive={openProjectPicker}
          onDropFile={openDroppedFile}
          onTrySample={openSample}
          onOpenStudio={() => setIntro(true)}
        />
      </main>
      ) : (
    <main className="ui-root flex h-[100dvh] w-screen flex-col overflow-hidden selection:bg-[var(--ui-accent)]/40">
      <MobileLimitationModal isOpen={showMobileWarning} onClose={() => setShowMobileWarning(false)} />
      <CommandBar isOpen={isCommandBarOpen} onClose={() => setIsCommandBarOpen(false)} commands={commands} />
      <ShortcutHelp isOpen={isShortcutHelpOpen} onClose={() => setIsShortcutHelpOpen(false)} commands={commands} />
      <ExportModal />
      <ProofSheetModal />
      <BatchExportModal />
      <EditorModals />
      <FloatingHistogram />
      <VideoExportModal />

      {!shell.panelsHidden && <TopBar onGuide={showReader} onOpenStudio={STUDIO_ENABLED ? () => openStudio() : undefined} />}

      {reader && <EditorGuide state={reader} change={setReader} commands={commands} />}
      <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
        <AnimatePresence initial={false}>
          {shell.leftOpen && !shell.panelsHidden && (
            <motion.aside
              key="left-panel"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              className={`z-30 w-full shrink-0 border-[var(--ui-line)] bg-[var(--ui-panel)] md:relative md:w-[280px] md:border-r md:shadow-none ${browsingEffects
                ? "max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:h-[51dvh] max-md:border-t"
                : "max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:max-w-[320px] max-md:border-r max-md:shadow-2xl"}`}
              aria-label="Editor library"
            >
              <LeftPanel onPhotoDestination={openPhotoDestination} studio={
                <StudioPanel exposureOnly={!STUDIO_ENABLED} tool={STUDIO_ENABLED ? studioTool : "exposure"} setTool={setStudioTool}
                  openGuide={STUDIO_ENABLED ? setGuide : () => setReader({ id: "studio-exposure", pinned: false })} />
              } />
            </motion.aside>
          )}
        </AnimatePresence>

        <PhotoCanvas />

        {!shell.panelsHidden && (
          <aside
            className={`shrink-0 border-t border-[var(--ui-line)] bg-[var(--ui-panel)] md:h-auto md:w-[328px] md:border-l md:border-t-0 ${browsingEffects ? "max-md:invisible max-md:h-[51dvh]" : "max-md:h-[46dvh]"}`}
            aria-label="Edit controls"
          >
            <RightPanel focusSection={developFocus} onSectionFocused={clearDevelopFocus} />
          </aside>
        )}
      </div>
    </main>
      )}
    </>
  );
}

export default function EditorPage() {
  return (
    <EditorProvider>
      <ShellProvider>
        <EditorLayout />
      </ShellProvider>
    </EditorProvider>
  );
}
