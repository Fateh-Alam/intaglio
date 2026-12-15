"use client";

import { useContext, useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { IconX } from "@tabler/icons-react";
import { FeedbackContext } from "../../ui/Interface";
import "./reference-dialog.css";

type Props = {
  title: string;
  eyebrow: string;
  icon: ReactNode;
  close: () => void;
  children: ReactNode;
  tools?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  action?: { label: string; run: () => void; disabled: boolean };
};

/** A native modal keeps the underlying photo and keyboard commands out of focus. */
export function ReferenceDialog({ title, eyebrow, icon, close, children, tools, footer, wide, action }: Props) {
  const feedback = useContext(FeedbackContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    return () => panel.close();
  }, []);

  return <div data-personality={feedback ? "" : undefined}>
    <dialog ref={dialog} role="dialog" aria-modal="true" aria-labelledby={heading}
      className="sg-reference ui-root fixed inset-0 m-auto flex max-h-[90dvh] w-[calc(100%_-_2rem)] flex-col overflow-hidden rounded-[18px] border-0 p-0 ring-1 ring-inset ring-[var(--ui-line-strong)] shadow-[var(--ui-shadow-pop)] backdrop:bg-black/75 backdrop:backdrop-blur-md"
      style={{ maxWidth: wide ? 792 : 672, backgroundColor: "var(--ui-panel)" }}
      onCancel={event => { event.preventDefault(); close(); }}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); close(); }
      }}
      onKeyUp={event => event.stopPropagation()}
      onClick={event => {
        if (event.target !== event.currentTarget) {
          if ((event.target as Element).closest("button, summary")) feedback?.play("key");
          return;
        }
        const box = event.currentTarget.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
      }}
    >
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-4 border-b border-[var(--ui-line)] px-6 py-5">
        <div className="mr-auto">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ui-accent-strong)]">
            {icon}{eyebrow}
          </div>
          <h3 id={heading} className="mt-1 text-[18px] font-semibold tracking-[-0.015em] text-[var(--ui-text)]">{title}</h3>
        </div>
        {tools}
        <button type="button" aria-label={"Close " + title.toLowerCase()} onClick={close}
          className="sg-reference-close ui-focus grid size-8 place-items-center rounded-[8px] text-[var(--ui-text-2)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ui-text)]">
          <IconX size={16} />
        </button>
      </div>
      {children}
      <div className="flex shrink-0 items-center justify-between gap-4 border-t border-[var(--ui-line)] bg-[var(--ui-chrome)]/60 px-6 py-3 text-[12px] text-[var(--ui-text-2)]">
        {footer}
        <button type="button" onClick={action?.run ?? close} disabled={action?.disabled}
          className="sg-reference-done disabled:opacity-40 disabled:cursor-default ui-focus ml-auto h-9 min-w-24 rounded-[10px] bg-[var(--ui-accent)] px-4 text-[12.5px] font-semibold text-[var(--ui-accent-ink)] shadow-[0_1px_0_rgba(255,255,255,0.15)_inset] transition-colors hover:bg-[var(--ui-accent-strong)]">
          {action?.label ?? "Done"}
        </button>
      </div>
    </dialog>
  </div>;
}
