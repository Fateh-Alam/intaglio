"use client";

import React from "react";
import { flushSync } from "react-dom";
import { irisTransition } from "../ui/irisTransition";
import { OpeningScore } from "./onboarding/score";
import { loadFeedback } from "../ui/feedback";
import dynamic from "next/dynamic";
import type { GuideState } from "../guide/EditorGuide";
import { IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { AnimatePresence, motion } from "framer-motion";
import { EditorProvider, useEditorState } from "./hooks/useEditorState";
import UpdaterProgress from "../ui/UpdaterProgress";
import StartScreen from "../components/StartScreen";
import MobileLimitationModal from "../components/MobileLimitationModal";
import { CommandBar, ShortcutHelp } from "../components/CommandBar";
import { DEFAULT_SETTINGS, DEFAULT_ASSET_METADATA } from "./pageTypes";
import { ExportModal } from "./components/ExportModal";
import { ContactSheet } from "./components/ContactSheet";
import { ProofSheetModal } from "./components/ProofSheetModal";
import { BatchExportModal } from "./components/BatchExportModal";
import { ShellProvider, useShell } from "./shell/useShell";
import { useShellShortcuts } from "./shell/useShellShortcuts";
import { useShellCommands } from "./shell/useShellCommands";
import { useDesktopBridge } from "./shell/useDesktopBridge";
import { TopBar } from "./shell/TopBar";
import { PhotoCanvas } from "./shell/PhotoCanvas";
import { LeftPanel, RightPanel } from "./shell/SidePanels";
import type { PhotoDestination } from "./shell/EffectsTab";
import { useSwitchRightMode } from "./shell/useSwitchRightMode";
import { EditorModals } from "./shell/EditorModals";
import { useNativeViewportBenchmark } from "./render/nativeViewportBenchmark";
import { isDesktopApp, syncInterfaceMenu } from "../lib/platform";
import { FloatingHistogram } from "./develop/FloatingHistogram";
import type { DevelopSectionFocus } from "./develop/DevelopPanel";
import { createDefaultGradeGraph } from "../lib/gradeGraph";
import { moveGradeNode } from "./render/compileGradeGraph";
import { StudioPanel, type StudioTool } from "./studio/StudioPanel";
import { StudioGuide } from "./studio/StudioGuide";
import type { IntroExit } from "./onboarding/FirstLight";
import { clearPhraseFromLocation, forgetPhrase, pendingPhrase, phraseFromLocation, rememberPhrase } from "./onboarding/keepsake";
import { VideoExportModal } from "./components/VideoExportModal";
import { InterfaceContext, FeedbackContext, useInterface, type InterfaceMode } from "../ui/Interface";
import { InterfaceTrial } from "./onboarding/InterfaceTrial";
import { TaskBar } from "./shell/TaskBar";
import "./personality.css";
import "./tools.css";

import { Celebration } from "./after/Celebration";
import { editionId } from "../lib/editions";
const AfterHours = dynamic(()=>import("./after/AfterHours"),{ssr:false});
const WhatsNew = dynamic(() => import("./components/WhatsNew"), { ssr: false });
const AppSettings = dynamic(() => import("../ui/AppSettings"), { ssr: false });
const EditorGuide = dynamic(() => import("../guide/EditorGuide"), { ssr: false });

const DESKTOP_BUILD = process.env.NEXT_PUBLIC_ETCH_TARGET === "desktop";
const INTRO_KEY = "silvergrain:first-light:1";
const FirstLight = DESKTOP_BUILD ? React.lazy(() => import("./onboarding/FirstLight")) : null;
function firstVisit() {
  if (!DESKTOP_BUILD || typeof window === "undefined") return false;
  const query = new URLSearchParams(window.location.search);
  if (query.has("sample") || query.has("etchViewportBench")) return false;
  if (query.has("choose")) return true;
  try { return !localStorage.getItem(INTRO_KEY); } catch { return true; }
}


type DrawerSize = "small" | "normal" | "large";

function DrawerHandle({ size, resize }: { size: DrawerSize; resize: (size: DrawerSize) => void }) {
  const start = React.useRef<number | null>(null);
  const up = size === "small" ? "normal" : "large";
  const down = size === "large" ? "normal" : "small";
  return <div className="sg-resize" role="group" aria-label="Tools height">
    <button type="button" className="ui-focus" aria-label="Expand tools" disabled={size === "large"}
      onClick={() => resize(up)}><IconChevronUp size={17}/></button>
    <button type="button" className="sg-grip ui-focus"
      aria-label={size === "normal" ? "Enlarge tools" : "Restore tools height"}
      onPointerDown={event => {
        if (!event.isPrimary) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = event.clientY;
      }}
      onPointerCancel={() => {start.current = null;}}
      onClick={event => {
        const delta = !event.detail || start.current === null ? 0 : event.clientY - start.current;
        start.current = null;
        resize(delta < -12 ? up : delta > 12 ? down : size === "normal" ? "large" : "normal");
      }} />
    <button type="button" className="ui-focus" aria-label="Collapse tools" disabled={size === "small"}
      onClick={() => resize(down)}><IconChevronDown size={17}/></button>
  </div>;
}

function EditorLayout({ui}: {ui: ReturnType<typeof useInterface>}) {
  const {
    drafts, resumeDraft, forgetDraft, resuming, sourceFile, showMobileWarning, setShowMobileWarning, imageSrc, setImageSrc, openImagePicker, openProjectPicker, openDroppedFile, setSettings, addToHistory,
    setImageName, setImageInfo, setAssetMetadata, isCommandBarOpen, setIsCommandBarOpen, appCommands, isShortcutHelpOpen, updateSettings,
    setIsShortcutHelpOpen, handleUndo, handleRedo, setActivePlateId, setGradeGraph,
  } = useEditorState();
  const shell = useShell();
  // A RAW redevelopment changes the display URL but keeps the same source.
  const { setPreview, setPicking, setCropDraft, setSelectedComponentId, setCompare, setSelectedTitleId } = shell;
  React.useLayoutEffect(() => {
    if (!sourceFile) return;
    setPreview(null);
    setPicking(null);
    setCropDraft(null);
    setSelectedComponentId(null);
    setSelectedTitleId(null);
    setCompare("off");
  }, [sourceFile, setPreview, setPicking, setCropDraft, setSelectedComponentId, setCompare, setSelectedTitleId]);
  const [drawer, setDrawer] = React.useState<DrawerSize>("normal");
  const { feedback, mode, neutral, choose } = ui;
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [trial, setTrial] = React.useState(false);
  const [switchScore] = React.useState(() => new OpeningScore());
  React.useEffect(() => () => switchScore.dispose(), [switchScore]);
  const panels = React.useRef<HTMLDivElement>(null);
  const scroll = React.useRef(new Map<string, number>());
  // During the closing half of the iris, take the most recent choice.
  // The visible mode still represents the outgoing surface until the shutter closes.
  const pendingInterface = React.useRef<InterfaceMode | null>(null);
  const switchInterface = (next: InterfaceMode) => {
    // A captured drag or an active system dialog finishes on its original surface.
    if (document.querySelector('.sg-slider[data-held], [aria-modal=true]:not(.sg-command-modal, .sg-settings-modal)') && !isCommandBarOpen) {
      void syncInterfaceMenu(!!feedback);
      return;
    }
    if (pendingInterface.current !== null) {
      pendingInterface.current = next;
      return;
    }
    if (next === mode || intro) { void syncInterfaceMenu(mode === "tactile"); return; }
    if (loadFeedback().sound) switchScore.play(next === "tactile" ? "personality" : "deadass");
    pendingInterface.current = next;
    irisTransition(next, () => {
      const requested = pendingInterface.current;
      pendingInterface.current = null;
      if (!requested || requested === mode) {
        void syncInterfaceMenu(mode === "tactile");
        return;
      }
      flushSync(() => {
        shell.setViewToolsOpen(false);
        setDrawer("normal");
        choose(requested);
      });
    });
  };
  React.useLayoutEffect(() => {
    if (!mode || !panels.current) return;
    const panel = panels.current;
    const savedPositions = scroll.current;
    const restore = Array.from(panel.querySelectorAll<HTMLElement>(".sg-inspector .ui-scroll, .sg-develop"));
    const prefix = [mode, shell.rightMode, shell.leftTab, shell.leftOpen].join("/");
    restore.forEach((el, i) => { el.scrollTop = savedPositions.get(prefix + i) ?? 0; });
    return () => { restore.forEach((el, i) => savedPositions.set(prefix + i, el.scrollTop)); };
  }, [mode, shell.rightMode, shell.leftOpen, shell.leftTab]);
  useNativeViewportBenchmark(imageSrc, setSettings, (brightness) => updateSettings({ brightness }, "Exposure"), () => {
    setActivePlateId("lift");
    shell.setRightMode("masks");
    shell.setShowMaskOverlay(true);
  }, () => setGradeGraph(moveGradeNode(createDefaultGradeGraph(), "curve", 1)));
  const [studioTool, setStudioTool] = React.useState<StudioTool>("motion");
  const [guide, setGuide] = React.useState<StudioTool | null>(null);
  const [intro, setIntro] = React.useState(firstVisit);
  const [introPhrase, setIntroPhrase] = React.useState<string | null>(null);
  const [developFocus, setDevelopFocus] = React.useState<DevelopSectionFocus>();
  const clearDevelopFocus = React.useCallback(() => setDevelopFocus(undefined), []);
  React.useEffect(() => {
    if (!DESKTOP_BUILD) return;
    const openLinkedIntro = () => {
      const linked = phraseFromLocation();
      if (linked !== null) { rememberPhrase(linked); clearPhraseFromLocation(); }
      const phrase = linked ?? pendingPhrase();
      if (phrase === null) return false;
      setTrial(false);
      setIntroPhrase(phrase);
      setIntro(true);
      return true;
    };
    openLinkedIntro();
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
    if (!imageSrc) return;
    setStudioTool(tool);
    shell.setPreview(null);
    shell.setPanelsHidden(false);
    shell.setLeftTab("studio");
    shell.setLeftOpen(true);
  };
  const [reader, setReader] = React.useState<GuideState | null>(null);
  const [news, setNews] = React.useState(false);
  const showReader = () => setReader({ id: reader?.id ?? "first-edit", pinned: false, resume: !reader });
  const surprise = () => setReader({ id: reader?.id ?? "first-edit", pinned: false, roll: true });
  const showNews = () => setNews(true);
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
  const openSettings = () => {
    if (intro || trial || guide || document.querySelector('.sg-slider[data-held], [aria-modal=true]:not([aria-label="Command bar"])')) return;
    setIsCommandBarOpen(false);
    setSettingsOpen(true);
  };
  React.useEffect(() => {
    if (isDesktopApp()) return;
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key === "," && !event.defaultPrevented) {
        event.preventDefault();
        if (!event.repeat) openSettings();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const commands = [...appCommands, {
    id: "app-settings", title: "Settings…", section: "Silvergrain", shortcut: "⌘,",
    keywords: ["preferences", "glitch", "personality", "deadass", "interface", "sounds", "defaults", ...(isDesktopApp() ? ["app icon", "dock", "haptics", "automatic updates"] : [])], run: openSettings,
  }, {
    id: "panel-motion", title: "Motion Prints", section: "Looks", keywords: ["studio", "animate", "loop"], run: () => openStudio("motion"),
  }, {
    id: "panel-film", title: "Film Stock Builder", section: "Looks", keywords: ["studio", "stock", "response"], run: () => openStudio("stock"),
  }, {
    id: "double-exposure", title: "Double Exposure", section: "Looks", disabled: !imageSrc,
    keywords: ["blend", "second photo", "overlay"], run: () => openPhotoDestination("exposure"),
  }, {
    id: "lens-halation", title: "Halation and Bloom", section: "Develop", disabled: !imageSrc,
    keywords: ["light", "optics"], run: () => openPhotoDestination("halation"),
  }, {
    id: "silvergrain-guide", title: "Silvergrain guide", section: "Help", keywords: ["tutorials", "docs", "learn", "practice"], run: showReader,
  }, ...(DESKTOP_BUILD ? [
    { id: "whats-new", title: "What’s new", section: "Help", run: showNews },
  ] : []), { id: "surprise-lesson", title: "Surprise me", section: "Help", keywords: ["dice", "random", "practice"], run: surprise },
    ...useShellCommands(switchInterface, {
      open: () => openStudio(), intro: DESKTOP_BUILD ? () => setIntro(true) : undefined, guide: () => setGuide(studioTool),
    })];
  const availableCommands = imageSrc ? commands : commands.filter(command =>
    ["Help", "Interface", "Silvergrain"].includes(command.section) || ["open-image", "load-project-session"].includes(command.id));
  const [linkedEdition, setLinkedEdition] = React.useState<string>();
  const { after, setAfter } = shell;
  React.useEffect(()=>{
    if (!imageSrc) return;
    const url = new URL(location.href);
    const id=url.searchParams.get("edition") ?? url.searchParams.get("remix");
    if(!editionId(id) && !url.searchParams.has("press"))return;
    if(editionId(id))setLinkedEdition(id);
    setAfter(editionId(id)?"shelf":"press");
    for(const key of ["edition","remix","press"])url.searchParams.delete(key);
    window.history.replaceState(window.history.state,"",url.href);
  },[imageSrc, setAfter]);
  const blocked = Boolean(after || shell.contactSheetOpen || settingsOpen || news || isShortcutHelpOpen || intro || guide || trial || (reader && !reader.pinned));
  useShellShortcuts(Boolean(imageSrc) && !blocked && !isCommandBarOpen);
  const browsingEffects = shell.leftOpen && shell.leftTab === "effects" && !shell.panelsHidden;
  useDesktopBridge({
    commands: blocked ? [] : availableCommands,
    openFile: (file) => { setTrial(false); setIntro(false); void openDroppedFile(file); },
    undo: () => { if (!blocked) handleUndo(); },
    redo: () => { if (!blocked) handleRedo(); },
    openCommandBar: () => { if (!blocked) setIsCommandBarOpen(true); },
  });

  const openSample = React.useCallback((name = "Demo Sample", changes: Partial<typeof DEFAULT_SETTINGS> = {}) => {
    const developing = { ...DEFAULT_SETTINGS, ...changes };
    setSettings(developing);
    if (Object.keys(changes).length) addToHistory(developing,"First Light");
    setImageSrc("/demo.jpg");
    setImageName(name);
    setImageInfo({ width: 2000, height: 2500, fileType: "image/jpeg" });
    setAssetMetadata(DEFAULT_ASSET_METADATA);
  }, [addToHistory, setSettings, setImageSrc, setImageName, setImageInfo, setAssetMetadata]);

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
    } else if (query.has("sample") && query.get("sample") !== "photos") {
      openSample("Firebird");
      const url = new URL(window.location.href);
      url.searchParams.delete("sample");
      const lesson = query.get("lesson");
      if (lesson) setReader({ id: lesson, pinned: true });
      url.searchParams.delete("lesson");
      window.history.replaceState(window.history.state, "", url.href);
    }
  }, [imageSrc, openSample, setImageInfo, setImageName, setImageSrc]);

  if (!mode) return <div className="h-[100dvh] bg-[#141415]" />;
  if (trial && !imageSrc) {
    return <InterfaceTrial onChoose={value => {
      if (value) choose(value);
      setTrial(false);
    }} />;
  }
  const showLibrary = shell.leftOpen && !shell.panelsHidden && !(feedback && shell.cropDraft);
  return (
    <InterfaceContext.Provider value={{...ui, mode, choose: switchInterface, compare: () => setTrial(true), openSettings}}>
      {settingsOpen && <AppSettings close={() => setSettingsOpen(false)}
        open={target => {
          setSettingsOpen(false);
          if (target === "guide") showReader();
          if (target === "shortcuts") setIsShortcutHelpOpen(true);
          if (target === "news") showNews();
          if (target === "film" && DESKTOP_BUILD) setIntro(true);
        }} />}
      {intro && FirstLight && <React.Suspense fallback={<div className="fixed inset-0 z-[1000] bg-[#151518]" />}>
        <FirstLight linkPhrase={introPhrase} hasPhoto={!!imageSrc} exit={(choice: IntroExit) => {
          if (choice.mode) choose(choice.mode);
          closeIntro();
          if (choice.kind === "open" && !imageSrc) openImagePicker();
          if (choice.kind === "sample" && !imageSrc) {
            openSample("Firebird", choice.settings);
            shell.setPanelsHidden(false);
            shell.setRightMode("develop");
          }
        }} />
      </React.Suspense>}
      {news && <WhatsNew close={() => setNews(false)} />}
      {guide && <StudioGuide tool={guide} setTool={setGuide} close={() => setGuide(null)} />}
      {!imageSrc ? (
      <main data-personality={feedback ? "" : undefined} className="flex min-h-[100dvh] w-screen">
        {reader && <EditorGuide state={reader} change={setReader} commands={commands} startPractice={() => openSample("Firebird")} />}
        <CommandBar isOpen={isCommandBarOpen} onClose={() => setIsCommandBarOpen(false)} commands={availableCommands} />
        <ShortcutHelp isOpen={isShortcutHelpOpen} onClose={() => setIsShortcutHelpOpen(false)} commands={commands} />
        <StartScreen
          desktop={DESKTOP_BUILD ? { showReader, showNews, surprise } : undefined}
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
          onTrySample={() => openSample("Firebird")}
          onOpenStudio={DESKTOP_BUILD ? () => setIntro(true) : undefined}
        />
      </main>
      ) : (
    <main data-personality={feedback ? "" : undefined} data-neutral={(neutral || (!showLibrary && shell.rightMode === "grade")) || undefined}
      onClickCapture={feedback ? event => {
        const key = (event.target as Element).closest("button:enabled, label.sg-look-action");
        if (!key || key.closest(".sg-appearance") ||
          key.matches('[role="menuitemcheckbox"],[role="radio"][aria-checked="true"],.sg-value')) return;
        feedback.play(key.matches('[role="switch"],[role="radio"]') ? "rocker" : "key");
      } : undefined}
      className="ui-root flex h-[100dvh] w-screen flex-col overflow-hidden selection:bg-[var(--ui-accent)]/40">
      <MobileLimitationModal isOpen={showMobileWarning} onClose={() => setShowMobileWarning(false)} />
      <CommandBar isOpen={isCommandBarOpen} onClose={() => setIsCommandBarOpen(false)} commands={availableCommands} />
      <ShortcutHelp isOpen={isShortcutHelpOpen} onClose={() => setIsShortcutHelpOpen(false)} commands={commands} />
      <ExportModal />
      <ProofSheetModal />
      <Celebration/>
      {after && <AfterHours key={imageSrc} linkedEdition={linkedEdition} clearLink={()=>setLinkedEdition(undefined)}/>}
      {shell.contactSheetOpen && <ContactSheet key={imageSrc} />}
      <BatchExportModal />
      <EditorModals />
      <FloatingHistogram />
      <VideoExportModal />

      {!shell.panelsHidden && <TopBar onGuide={showReader} onOpenStudio={() => openStudio()} onSettings={openSettings} />}

      {reader && <EditorGuide state={reader} change={setReader} commands={commands} />}
      <div ref={panels} className="sg-workspace relative flex min-h-0 flex-1 flex-col md:flex-row"
        data-tool={shell.cropDraft ? "crop" : showLibrary ? shell.leftTab : shell.rightMode}
        data-drawer={drawer} data-hidden={shell.panelsHidden || undefined}
        onClickCapture={event => {
          if (drawer === "small" && (event.target as Element).closest(".sg-tasks :is(.sg-task,.sg-option)")) setDrawer("normal");
        }}>
        {feedback && !shell.panelsHidden && <DrawerHandle size={drawer} resize={setDrawer} />}
        <AnimatePresence initial={false}>
          {showLibrary && (
            <motion.aside
              key="left-panel"
              initial={feedback ? false : { opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={feedback ? { opacity: 0 } : { opacity: 0, x: -16 }}
              transition={{ duration: feedback ? 0 : 0.22, ease: [0.2, 0.8, 0.2, 1] }}
              className={`sg-inspector sg-catalog z-30 w-full shrink-0 border-[var(--ui-line)] bg-[var(--ui-panel)] md:relative md:w-[280px] md:border-r md:shadow-none ${browsingEffects
                ? "max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:h-[51dvh] max-md:border-t"
                : "max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:max-w-[320px] max-md:border-r max-md:shadow-2xl"}`}
              aria-label="Editor library"
            >
              <LeftPanel onPhotoDestination={openPhotoDestination} studio={
                <StudioPanel tool={studioTool} setTool={setStudioTool} openGuide={setGuide} />
              } />
            </motion.aside>
          )}
        </AnimatePresence>

        <PhotoCanvas key="photograph" />
        {feedback && !shell.panelsHidden && <TaskBar onStudio={() => openStudio()} />}

        {!shell.panelsHidden && (
          <aside key="adjustments" hidden={!!feedback && showLibrary}
            className={`sg-inspector sg-adjustments shrink-0 border-t border-[var(--ui-line)] bg-[var(--ui-panel)] md:h-auto md:w-[328px] md:border-l md:border-t-0 ${browsingEffects ? "max-md:invisible max-md:h-[51dvh]" : "max-md:h-[46dvh]"}`}
            aria-label="Edit controls"
          >
            <RightPanel focusSection={developFocus} onSectionFocused={clearDevelopFocus} />
          </aside>
        )}
      </div>
    </main>
      )}
    </InterfaceContext.Provider>
  );
}

export default function EditorPage() {
  const ui = useInterface();
  return (
    <EditorProvider>
      <ShellProvider>
        <FeedbackContext.Provider value={ui.feedback}>
          <div className="sg-editor">
            <EditorLayout ui={ui} />
            {DESKTOP_BUILD && <UpdaterProgress />}
          </div>
        </FeedbackContext.Provider>
      </ShellProvider>
    </EditorProvider>
  );
}
