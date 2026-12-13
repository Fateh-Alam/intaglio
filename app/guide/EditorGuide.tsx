"use client";

import { useEffect, useRef, useState } from "react";
import { IconChevronLeft, IconChevronRight, IconX } from "@tabler/icons-react";
import { Reader } from "./Reader";
import { finishLesson } from "./progress";
import { pageKey } from "./learning";
import { byId } from "./reference";
import { lessons, type Lesson } from "./lessons";
import type { AppCommand } from "../types/editor";
import { useShell } from "../editor/shell/useShell";

// Only offer panel changes. Never invoke an edit, export or toggle a pending crop.
const panels: Record<string, string> = {
  "studio-exposure": "Effects", "first-edit": "Edit", history: "Versions", watermark: "Text", video: "Effects",
  match: "Edit", dither: "Effects", "studio-looks": "Effects", effects: "Effects",
  films: "Looks", recipes: "Looks", postcard: "Looks", geometry: "Edit",
  glow: "Edit", texture: "Edit", beam: "Edit", histogram: "Edit",
  "Individual effects": "Effects", "Studio looks": "Effects", "Film stocks": "Looks", Recipes: "Looks",
  "Light & color": "Edit", Masks: "Masks", "Advanced color": "Grade", "Text & layout": "Text",
};

// Each step can move between tools. Empty strings leave the current view alone.
const projectSteps: Record<string, string[]> = {
  "first-edit": ["Edit", "Edit", "Looks", "", ""],
  postcard: ["Looks", "", "Masks", "Text", ""],
  backlight: ["Edit", "Edit", "Masks", "Masks", "Masks"],
  street: ["Edit", "Masks", "Masks", "Edit", ""],
  night: ["Edit", "Edit", "Edit", "Text", ""],
  print: ["", "Effects", "Effects", "Effects", "Text"],
  series: ["Looks", "", "Edit", "", ""],
};

function toolFor(lesson: Lesson, step: number) {
  if (lesson.section === "Film stocks" && step === 2) return "Edit";
  return projectSteps[lesson.id]?.[step] ?? panels[lesson.id] ?? panels[lesson.section];
}

export interface GuideState { id: string; pinned: boolean }

export default function EditorGuide({ state, change, commands }: { state: GuideState; commands: AppCommand[]; change: (next: GuideState | null) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const lesson = byId.get(pageKey(state.id).id) ?? lessons[0];
  const last = step === lesson.steps.length;
  const close = () => change(null);
  const shell = useShell();
  const label = toolFor(lesson, step);
  const command = label && !shell.cropDraft && commands.find(c => c.id === "panel-" + label.toLowerCase());

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    return () => el.close();
  }, [state.pinned]);

  if (state.pinned) return <section aria-label="Guided practice" className="sg-practice">
    <button className="sg-return" onClick={() => change({ id: state.id, pinned: false })}>
      {lesson.title} · {last ? "Check" : (step + 1) + "/" + lesson.steps.length}
    </button>
    <p aria-live="polite">{last ? lesson.check : lesson.steps[step]}</p>
    <div>
      {command && !last && <button className="sg-open-tool" onClick={() => {
        shell.setPanelsHidden(false);
        command.run();
      }}>Open {label}</button>}
      <button aria-label="Previous step" disabled={!step} onClick={() => setStep(step - 1)}><IconChevronLeft size={17} /></button>
      {last ? <button onClick={() => { finishLesson(lesson.id); close(); }}>Finish</button>
        : <button aria-label="Next step" onClick={() => setStep(step + 1)}><IconChevronRight size={17} /></button>}
      <button aria-label="End practice" onClick={close}><IconX size={17} /></button>
    </div>
  </section>;

  return <dialog className="sg-guide-dialog" ref={dialog} aria-label="Silvergrain guide"
    onCancel={close} onKeyDown={event => event.stopPropagation()}>
    <Reader initialId={state.id} close={close} practice={id => {
      if (id !== state.id) setStep(0);
      change({ id, pinned: true });
    }} />
  </dialog>;
}
