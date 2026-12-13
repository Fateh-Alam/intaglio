"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

interface Preferences {
  version: string;
  available: boolean;
  automatic: boolean | null;
  lastAttempt: number | null;
}

// Keep a pending command alive across tab changes. Reopening Settings must
// not offer a second check or present an older value while a write finishes.
type Job = { kind: "check" | "save"; finished: Promise<string> };
let pending: Job | null = null;

async function request<T>(name: string, args?: Record<string, unknown>) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(name, args);
}

const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

function lastAttempt(seconds: number | null) {
  const time = seconds && new Date(seconds * 1000);
  return time && Number.isFinite(time.getTime()) ? "Last attempt on " + date.format(time) : "No checks recorded yet.";
}

export default function UpdatePreferences() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [job, setJob] = useState<Job | null>(() => pending);
  const [busy, setBusy] = useState(!!pending);
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        if (job) {
          const message = await job.finished;
          if (!active) return;
          setError(message);
          // Reload the confirmed preference and native timestamp after each command.
        }
        const info = await request<Preferences>("update_preferences");
        if (!info?.version) throw new Error("Missing app version");
        if (active) setPrefs(info);
      } catch {
        if (active) setError("Couldn’t read the update settings. Try again.");
      } finally {
        if (active) setBusy(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [job, revision]);

  function run(kind: Job["kind"], automatic?: boolean) {
    if (pending || busy) return;
    setError("");
    setBusy(true);
    const command = kind === "check"
      ? request<void>("check_for_updates")
      : request<boolean>("set_automatic_updates", { automatic });
    const finished = command.then(() => "", () => kind === "check"
      ? "Couldn’t start the update check. You can also use the Silvergrain menu."
      : "Couldn’t save the preference. The previous setting is unchanged."
    ).finally(() => { pending = null; });
    pending = { kind, finished };
    setJob(pending);
  }

  return <section className="sg-pref-group">
    <h4>Software updates</h4>
    {prefs ? <>
      <div className="sg-pref-row sg-pref-release">
        <Image alt="" width={66} height={66} src="/app-icons/edgeprint.png" unoptimized />
        <span>Silvergrain {prefs.version}
          <small>{prefs.available ? lastAttempt(prefs.lastAttempt) : "Updates are disabled in this build."}</small>
        </span>
        {prefs.available && <button type="button" className="sg-pref-action ui-focus" disabled={busy}
          onClick={() => run("check")}>{busy && job?.kind === "check" ? "Checking…" : "Check for Updates"}</button>}
      </div>
      {prefs.available && <>
        <label className="sg-pref-row">
          <span>Check automatically
            <small id="sg-check-frequency">Check at launch, at most once a day. Silvergrain asks before downloading and installing.</small>
          </span>
          <input type="checkbox" role="switch" aria-label="Check automatically" aria-describedby="sg-check-frequency"
            disabled={busy} checked={prefs.automatic === true} onChange={event => run("save", event.currentTarget.checked)} />
        </label>
        {prefs.automatic === null && <p role="status">Your saved choice couldn’t be read. Automatic checks are paused.</p>}
      </>}
    </> : !error && <p role="status">Reading update settings…</p>}
    {error && <div className="sg-pref-row">
      <span role="alert">{error}</span>
      <button type="button" className="sg-pref-action ui-focus" onClick={() => {
        setJob(null);
        setError("");
        setBusy(true);
        refresh(n => n + 1);
      }}>Reload</button>
    </div>}
  </section>;
}
