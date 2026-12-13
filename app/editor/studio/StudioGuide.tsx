"use client";

import { IconBook2 } from "@tabler/icons-react";
import { Segmented } from "../../ui/Controls";
import { ReferenceDialog } from "../components/ReferenceDialog";
import { STUDIO_TOOLS, type StudioTool } from "./StudioPanel";
import { LESSONS } from "./lessons";

export function StudioGuide({ tool, setTool, close }: { tool: StudioTool; setTool: (tool: StudioTool) => void; close: () => void }) {
  const lesson = LESSONS[tool];
  return <ReferenceDialog wide title={lesson.title} eyebrow="Creative Studio" icon={<IconBook2 size={15} stroke={1.8} />} close={close}
    tools={<Segmented label="Creative Studio tutorials" value={tool} onChange={setTool} options={STUDIO_TOOLS} className="w-[min(248px,100%)]" />}>
    <article key={tool} aria-label={lesson.title} tabIndex={0}
      className="sg-reference-paper ui-scroll overflow-y-auto px-6 py-5 sm:px-9">
      <p className="text-[14px] leading-relaxed text-[var(--ui-text-2)]">{lesson.project}</p>
      {lesson.sections.map(section => <section key={section.title} className="mt-5 border-t border-[var(--ui-line)] pt-5">
        <h4 className="text-[16px] font-semibold tracking-tight">{section.title}</h4>
        <ol className="sg-lesson-steps mt-3 space-y-3 text-[13.5px] leading-relaxed text-[var(--ui-text-2)]">
          {section.steps.map(step => <li key={step}>{step}</li>)}
        </ol>
      </section>)}
    </article>
  </ReferenceDialog>;
}
