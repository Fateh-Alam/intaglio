"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { STUDIO_TOOLS, type StudioTool } from "./StudioPanel";
import { LESSONS } from "./lessons";

function StudioDialog({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    panel?.showModal();
    return () => panel?.close();
  }, []);
  return <dialog ref={dialog} aria-labelledby={label} onCancel={(event) => { event.preventDefault(); onClose(); }}
    className="ui-root fixed m-auto max-h-[94dvh] w-[min(1050px,94vw)] overflow-y-auto rounded-[22px] border border-white/15 bg-[var(--ui-panel)] p-0 text-[var(--ui-text)] shadow-[0_30px_100px_#000b] backdrop:bg-black/75">
    <button type="button" aria-label="Close" onClick={onClose} className="ui-focus absolute right-3 top-3 z-10 grid size-9 place-content-center rounded-full border border-white/20 bg-black/40 hover:bg-black">
      <IconX size={17} />
    </button>
    {children}
  </dialog>;
}

export function StudioGuide({ tool, setTool, close }: { tool: StudioTool; setTool: (tool: StudioTool) => void; close: () => void }) {
  const lesson = LESSONS[tool];
  const article = useRef<HTMLElement>(null);
  return <StudioDialog onClose={close} label="etch-guide-title">
    <div className="grid md:grid-cols-[200px_1fr]">
      <nav aria-label="Creative Studio tutorials" className="grid content-start gap-1 border-b border-white/10 bg-white/[.035] p-5 md:border-b-0 md:border-r md:p-6">
        {STUDIO_TOOLS.map((item) => <button type="button" key={item.id} aria-current={tool === item.id ? "page" : undefined}
          onClick={() => { setTool(item.id); article.current?.scrollTo(0, 0); }}
          className={`ui-focus rounded-md px-3 py-2 text-left text-sm ${tool === item.id ? "bg-white/12 text-white" : "text-white/65 hover:bg-white/5"}`}>
          {LESSONS[item.id].title}
        </button>)}
      </nav>
      <article ref={article} className="ui-scroll max-h-[78dvh] min-h-[400px] overflow-y-auto px-6 pb-10 pt-11 md:px-12">
        <h1 id="etch-guide-title" className="text-3xl font-semibold tracking-tight">{lesson.title}</h1>
        <p className="mt-2 text-sm text-white/65">{lesson.project}</p>
        {lesson.sections.map((section) => <section key={section.title} className="mt-7">
          <h2 className="text-base font-semibold">{section.title}</h2>
          <ol className="mt-2.5 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-white/75">
            {section.steps.map((step) => <li className="pl-1" key={step}>{step}</li>)}
          </ol>
        </section>)}
      </article>
    </div>
  </StudioDialog>;
}
