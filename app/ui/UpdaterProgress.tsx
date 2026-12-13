"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { SilvergrainMark } from "../components/brand/SilvergrainMark";
import { IconDownload, IconPackage, IconRefresh, IconShieldCheck } from "@tabler/icons-react";
import { cancelUpdateDownload, onUpdateProgress, type UpdateProgress } from "../lib/platform";
import { FeedbackContext } from "./Interface";
import "./updater-progress.css";

const stages = {
  downloading: { title: "Downloading update", icon: IconDownload },
  verifying: { title: "Verifying signature", icon: IconShieldCheck },
  installing: { title: "Installing update", icon: IconPackage },
  restarting: { title: "Restarting Silvergrain", icon: IconRefresh },
};
const count = new Intl.NumberFormat("en-US");

export default function UpdaterProgress() {
  const [progress, setProgress] = useState<UpdateProgress | null>(null);

  useEffect(() => {
    let active = true;
    let release: (() => void) | undefined;
    void onUpdateProgress(next => {
      if (active) setProgress(next.phase === "idle" ? null : next);
    }).then(unlisten => {
      if (active) release = unlisten;
      else unlisten();
    }).catch(() => {
      // Native update checks, verification and error sheets work without the progress overlay.
    });
    return () => { active = false; release?.(); };
  }, []);

  if (!progress || progress.phase === "idle") return null;
  return <UpdateDialog key={progress.version} progress={progress} stage={stages[progress.phase]} />;
}

function UpdateDialog({ progress, stage }: {
  progress: UpdateProgress;
  stage: (typeof stages)[keyof typeof stages];
}) {
  const feedback = useContext(FeedbackContext);
  const panel = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const { phase, version, received, total } = progress;
  const downloading = phase === "downloading";
  const known = downloading && total !== null && total > 0 && total >= received;
  const fraction = known ? received / total : null;
  const percent = known ? Math.floor(received * 1000 / total) / 10 : null;
  const bytes = known
    ? count.format(received) + " of " + count.format(total) + " bytes"
    : count.format(received) + (received === 1 ? " byte" : " bytes") + (downloading ? " received" : " downloaded");
  const mb = (n: number) => (Math.floor(n / 100_000) / 10).toFixed(1);
  const size = known && total >= 1_000_000 ? mb(received) + " of " + mb(total) + " MB"
    : received >= 1_000_000 ? mb(received) + " MB " + (downloading ? "received" : "downloaded") : bytes;
  const Icon = stage.icon;

  useLayoutEffect(() => {
    const dialog = panel.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useLayoutEffect(() => {
    // The Enter that confirmed installation must never activate Cancel.
    heading.current?.focus({ preventScroll: true });
  }, [phase]);

  return <div data-personality={feedback ? "" : undefined}>
    <dialog ref={panel} data-update-progress="" role="dialog" aria-modal="true" aria-label="Silvergrain update"
      className="ui-root sg-updater fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-[480px] overflow-hidden rounded-[18px] border-0 p-0 ring-1 ring-inset ring-[var(--ui-line-strong)] shadow-[var(--ui-shadow-pop)] backdrop:bg-black/75 backdrop:backdrop-blur-md"
      style={{ backgroundColor: "var(--ui-panel)" }}
      onCancel={event => event.preventDefault()}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === "Escape") event.preventDefault();
        if (event.key === "Tab") {
          event.preventDefault();
          const cancel = event.currentTarget.querySelector<HTMLButtonElement>("button:enabled");
          if (cancel) cancel.focus();
          else heading.current?.focus();
        }
      }}
      onKeyUp={event => event.stopPropagation()}
    >
      <div className="px-6 py-5">
        <div className="sg-updater-label flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em]">
          {downloading ? <SilvergrainMark size={18} /> : <Icon size={15} stroke={1.8} aria-hidden />}
          Silvergrain <span className="ui-num normal-case">{version}</span>
        </div>
        <div className="mt-1 flex items-baseline justify-between gap-3">
          <h3 ref={heading} tabIndex={-1} aria-live="polite" aria-atomic="true"
            className="text-[18px] font-semibold tracking-[-0.015em] outline-none">{stage.title}</h3>
          {percent !== null && <span className="ui-num text-[14px] font-semibold">{percent}%</span>}
        </div>
        <div className="sg-updater-rail mt-4"
          role="progressbar" aria-label={downloading ? "Download progress" : stage.title}
          aria-valuenow={percent ?? undefined} aria-valuetext={downloading ? bytes : stage.title}>
          <span className="sg-updater-fill" style={fraction === null ? undefined : { width: fraction * 100 + "%" }} />
        </div>
        <p className="ui-num mt-2 text-[12px] text-[var(--ui-text-2)]" title={bytes}>{size}</p>
      </div>
      <div className="sg-updater-footer flex min-h-[62px] items-center justify-between gap-3 border-t border-[var(--ui-line)] px-6 py-3 text-[12px] text-[var(--ui-text-2)]">
        {downloading ? <DownloadActions focusHeading={() => heading.current?.focus()} /> :
          <p>{phase === "restarting" ? "Your update is installed." : "Keep Silvergrain open until it restarts."}</p>}
      </div>
    </dialog>
  </div>;
}

/** This control unmounts as soon as native verification starts. Only idle closes the dialog. */
function DownloadActions({ focusHeading }: { focusHeading: () => void }) {
  const locked = useRef(false);
  const [state, setState] = useState<"ready" | "pending" | "error">("ready");
  async function cancel() {
    if (locked.current) return;
    locked.current = true;
    focusHeading();
    setState("pending");
    try {
      await cancelUpdateDownload();
    } catch {
      locked.current = false;
      setState("error");
    }
  }

  return <>
    {state === "error" ? <p role="alert">Couldn’t cancel the download.</p> : <p>Silvergrain will restart after installation.</p>}
    <button type="button" className="sg-updater-cancel ui-focus" disabled={state === "pending"} onClick={cancel}>
      {state === "pending" ? "Cancelling…" : "Cancel download"}
    </button>
  </>;
}
