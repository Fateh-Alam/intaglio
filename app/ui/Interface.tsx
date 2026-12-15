"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { IconChevronDown } from "@tabler/icons-react";
import { readPreference, writePreference } from "./storage";
import { isDesktopApp, syncInterfaceMenu } from "../lib/platform";
import { bindEditorFeedback, ControlFeedback, type FeedbackOptions } from "./feedback";
import { flag, setFlag } from "./localPreferences";
import { ModeMark } from "./ModeMark";
import { Popover } from "./Popover";

export const FeedbackContext = createContext<ControlFeedback | null>(null);

export type InterfaceMode = "classic" | "tactile";
const preference = "silvergrain:interface:1";
export const titles = { classic: "Deadass", tactile: "Glitch" };

export function savedInterface() {
  return readPreference<InterfaceMode | null>(preference, null, (v): v is InterfaceMode => v === "classic" || v === "tactile");
}

/** Appearance is local to this installation. Never pass this to the document store. */
const subscribe = () => () => {};
export function useInterface() {
  const hydrated = React.useSyncExternalStore(subscribe, () => true, () => false);
  const [selected, setMode] = useState<InterfaceMode>(() => savedInterface() ?? "classic");
  const mode = hydrated ? selected : null;
  const [neutral, updateNeutral] = useState(() => flag("neutral"));
  const setNeutral = (enabled: boolean) => {
    updateNeutral(enabled);
    setFlag("neutral", enabled);
  };
  const [feedback] = useState(() => new ControlFeedback());
  useEffect(() => {
    if (mode) void syncInterfaceMenu(mode === "tactile");
    if (mode === "tactile") return bindEditorFeedback(feedback);
  }, [mode, feedback]);
  const choose = React.useCallback((value: InterfaceMode) => {
    if (value === "classic") feedback.dispose();
    setMode(value);
    writePreference(preference, value);
    void syncInterfaceMenu(value === "tactile");
  }, [feedback]);

  return { mode, choose, neutral, setNeutral, controls: feedback, feedback: mode === "tactile" ? feedback : null };
}

type InterfaceControls = {
  mode: InterfaceMode;
  controls: ControlFeedback;
  choose: (mode: InterfaceMode) => void;
  neutral: boolean;
  setNeutral: (on: boolean) => void;
  compare: () => void;
  openSettings: () => void;
};
export const InterfaceContext = createContext<InterfaceControls | null>(null);

export function InterfaceMenu({ start = false }: { start?: boolean }) {
  const controls = useContext(InterfaceContext);
  if (!controls) return null;
  const { mode, choose, neutral, setNeutral, compare } = controls;
  return (
    <div className="sg-appearance">
      <Popover side="bottom" align="end" width={222} trigger={({ open, toggle }) =>
        <button type="button" className="ui-focus sg-mode" onClick={toggle} aria-haspopup="menu" aria-expanded={open} aria-label={"Interface · " + titles[mode]}>
          <ModeMark mode={mode} />{titles[mode]}<IconChevronDown size={14} />
        </button>}>
        {(close) => <>
          {(["tactile", "classic"] as const).map(option => (
            <button type="button" role="menuitemradio" aria-checked={mode === option} key={option}
              className="sg-option ui-focus" onClick={() => { choose(option); close(); }}>
              <ModeMark mode={option} size={21} />{titles[option]}<span>{option === "tactile" ? "Tactile" : "Classic"}</span>
            </button>
          ))}
          {start && <button type="button" role="menuitem" className="sg-option ui-focus" onClick={() => { close(); compare(); }}>Compare interfaces…</button>}
          {!start && mode === "tactile" && <>
            <button type="button" role="menuitemcheckbox" className="sg-option ui-focus" aria-checked={neutral} onClick={() => setNeutral(!neutral)}>
              Neutral workspace<span aria-hidden>{neutral ? "On" : "Off"}</span>
            </button>
            <FeedbackOptionsList />
          </>}
          {isDesktopApp() && (
            <button type="button" role="menuitem" className="sg-option ui-focus" onClick={event => {
              // Restore focus to the persistent trigger when the dialog closes.
              event.currentTarget.closest(".sg-appearance")?.querySelector<HTMLButtonElement>(".sg-mode")?.focus();
              close();
              controls.openSettings();
            }}>
              Settings…<span aria-hidden>⌘,</span>
            </button>
          )}
        </>}
      </Popover>
    </div>
  );
}

function FeedbackOptionsList() {
  const feedback = useContext(FeedbackContext);
  const [options, setOptions] = useState(feedback?.options);
  if (!feedback || !options) return null;

  const preference = (key: keyof FeedbackOptions, label: string) => {
    return (
      <button role="menuitemcheckbox" type="button" aria-checked={options[key]} className="ui-focus sg-option"
        onClick={() => {
          const next = { ...options, [key]: !options[key] };
          feedback.setOptions(next);
          setOptions(next);
          if (key === "sound" && next.sound) feedback.play("rocker");
          if (key === "haptics" && next.haptics) feedback.play("tick");
        }}>
        {label}<span aria-hidden>{options[key] ? "On" : "Off"}</span>
      </button>
    );
  };

  return <>
    {preference("sound", "Control sounds")}
    {isDesktopApp() && preference("haptics", "Trackpad haptics")}
  </>;
}
