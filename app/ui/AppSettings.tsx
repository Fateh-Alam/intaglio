"use client";

import Image from "next/image";
import { useContext, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { IconCheck, IconSettings, IconX } from "@tabler/icons-react";
import icons from "../../src-tauri/app-icons.json";
import { requestAppIcon } from "../lib/platform";
import { FeedbackContext } from "./Interface";

const columns = 4;
const steps: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
const defaultIcon = icons[0].id;

export default function AppSettings({ close }: { close: () => void }) {
  const feedback = useContext(FeedbackContext);
  const dialog = useRef<HTMLDialogElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const confirmed = useRef<string | null>(null);
  const revision = useRef(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState("");

  useLayoutEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    const initialFocus = document.activeElement;
    const request = ++revision.current;
    void requestAppIcon().then(id => {
      if (!panel.open) return;
      confirmed.current = id;
      if (request !== revision.current) return;
      setSelected(id);
      if (document.activeElement === initialFocus) buttons.current.get(id)?.focus();
    }).catch(() => {
      if (panel.open && request === revision.current) setError("Couldn’t read the Dock icon. Choose one to try again.");
    });
    return () => panel.close();
  }, []);

  async function choose(id: string) {
    if (id === selected && !error) return;
    const request = ++revision.current;
    setSelected(id);
    setError("");
    feedback?.play("rocker");
    try {
      const saved = await requestAppIcon(id);
      // Native writes run in order. Retain each commit for rollback, but keep
      // the highlight on the latest choice during quick keyboard changes.
      confirmed.current = saved;
      if (request === revision.current) setSelected(saved);
    } catch {
      if (request !== revision.current) return;
      setSelected(confirmed.current);
      setError("Couldn’t change the Dock icon. Please try again.");
      if (buttons.current.get(id) === document.activeElement) buttons.current.get(confirmed.current ?? defaultIcon)?.focus();
    }
  }

  function navigate(event: KeyboardEvent, index: number) {
    const delta = steps[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    const { id } = icons[(index + delta + icons.length) % icons.length];
    buttons.current.get(id)?.focus();
    void choose(id);
  }

  function handleKey(event: KeyboardEvent<HTMLDialogElement>) {
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      // Keep buttons reachable even with keyboard navigation disabled in macOS.
      event.preventDefault();
      const stops = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not([tabindex="-1"])'));
      const index = stops.findIndex(button => button === document.activeElement);
      stops[(index + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    }
  }

  return (
    <div data-personality={feedback ? "" : undefined}>
      <dialog
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-settings-title"
        className="ui-root fixed inset-0 m-auto flex max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl flex-col overflow-hidden rounded-[18px] border-0 bg-[var(--ui-panel)] p-0 ring-1 ring-inset ring-[var(--ui-line-strong)] shadow-[var(--ui-shadow-pop)] backdrop:bg-black/75 backdrop:backdrop-blur-md"
        style={{ backgroundColor: "var(--ui-panel)" }}
        onClick={event => {
          if (event.target !== event.currentTarget) return;
          const box = event.currentTarget.getBoundingClientRect();
          if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close();
        }}
        onCancel={event => { event.preventDefault(); close(); }}
        onKeyDown={handleKey}
        onKeyUp={event => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--ui-line)] px-6 py-5">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ui-accent-strong)]">
              <IconSettings size={14} stroke={1.8} />
              Silvergrain
            </div>
            <h3 id="app-settings-title" className="mt-1 text-[18px] font-semibold tracking-[-0.015em] text-[var(--ui-text)]">
              Settings
            </h3>
          </div>
          <button type="button" aria-label="Close settings" onClick={close}
            className="ui-focus grid h-8 w-8 place-items-center rounded-[8px] text-[var(--ui-text-2)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ui-text)]">
            <IconX size={16} />
          </button>
        </div>

        <div className="ui-scroll space-y-2.5 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span id="app-icon-label" className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">App icon</span>
            <span id="app-icon-note" className="text-[11.5px] text-[var(--ui-text-2)]">
              Updates the Dock immediately. Finder keeps the standard icon.
            </span>
          </div>
          <div role="radiogroup" aria-labelledby="app-icon-label" aria-describedby="app-icon-note" className="grid grid-cols-4 gap-2">
            {icons.map(({ id, name }, index) => (
              <button
                type="button"
                role="radio"
                key={id}
                ref={node => { if (node) buttons.current.set(id, node); else buttons.current.delete(id); }}
                aria-checked={selected === id}
                tabIndex={(selected ?? defaultIcon) === id ? 0 : -1}
                onKeyDown={event => navigate(event, index)}
                onClick={event => { event.currentTarget.focus(); void choose(id); }}
                className="ui-focus relative flex min-w-0 flex-col items-center rounded-[12px] pt-1.5 pb-2 text-[12.5px] leading-4 font-semibold text-[var(--ui-text)] ring-1 ring-inset transition-colors aria-checked:bg-[var(--ui-accent-soft)] aria-checked:ring-[var(--ui-accent)]/50 aria-[checked=false]:bg-white/[0.025] aria-[checked=false]:ring-[var(--ui-line)] aria-[checked=false]:hover:bg-white/[0.05]"
              >
                <Image src={"/app-icons/" + id + ".png"} alt="" width={192} height={192} loading="eager" unoptimized draggable={false}
                  className="h-auto w-[clamp(64px,30dvh_-_120px,108px)] max-w-full" />
                {name}
                {selected === id && <span aria-hidden className="absolute top-2 right-2 grid size-4 place-items-center rounded-full bg-[var(--ui-accent)] text-[var(--ui-accent-ink)]">
                  <IconCheck size={12} stroke={3} />
                </span>}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="text-[12px] text-[var(--ui-accent-strong)]">{error}</p>}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--ui-line)] bg-[var(--ui-chrome)]/60 px-6 py-4">
          <button type="button" onClick={() => void choose(defaultIcon)}
            className="ui-focus h-10 flex-1 rounded-[10px] bg-[var(--ui-control)] px-4 text-[12.5px] font-medium text-[var(--ui-text-2)] ring-1 ring-inset ring-[var(--ui-line)] transition-colors hover:bg-[var(--ui-control-hover)] hover:text-[var(--ui-text)]">
            Reset to default
          </button>
          <button type="button" onClick={close}
            className="ui-focus h-10 flex-1 rounded-[10px] bg-[var(--ui-accent)] px-4 text-[12.5px] font-semibold text-[var(--ui-accent-ink)] shadow-[0_1px_0_rgba(255,255,255,0.15)_inset] transition-colors hover:bg-[var(--ui-accent-strong)]">
            Done
          </button>
        </div>
      </dialog>
    </div>
  );
}
