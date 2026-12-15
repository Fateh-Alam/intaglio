import { useContext, useEffect, useMemo, useState } from "react";
import { IconArrowUpRight, IconBook2, IconKeyboard, IconPlayerPlay, IconPlayerPlayFilled, IconVersions } from "@tabler/icons-react";
import { isDesktopApp } from "../lib/platform";
import { signaturePeaks } from "./feedback";
import { InterfaceContext } from "./Interface";
import { flag, setFlag, setTooltipTiming, tooltipTiming, type Tips } from "./localPreferences";

type SwitchProps = {
  title: string;
  detail: string;
  checked: boolean;
  change: (next: boolean) => void;
};

function Switch({ title, detail, checked, change }: SwitchProps) {
  return <label className="sg-pref-row">
    <span>{title}<small>{detail}</small></span>
    <input type="checkbox" role="switch" aria-label={title} checked={checked} onChange={event => change(event.target.checked)} />
  </label>;
}

function Preference({ name, ...props }: Pick<SwitchProps, "title" | "detail"> & { name: Parameters<typeof flag>[0] }) {
  const [value, setValue] = useState(() => flag(name));
  return <Switch {...props} checked={value} change={next => { setFlag(name, next); setValue(next); }} />;
}

const cues = [["load", "Import"], ["develop", "Develop"], ["save", "Save"], ["export", "Export"]] as const;

function SoundPreviews() {
  const { controls, mode } = useContext(InterfaceContext)!;
  const previews = useMemo(() => cues.map(([id, label]) => ({
    id, label,
    bars: signaturePeaks(id).map((peak, index) => {
      const half = Math.round(peak * 8) + 1;
      return "M" + (2 + index * 3) + " " + (10 - half) + "v" + half * 2;
    }).join(" "),
  })), []);

  useEffect(() => {
    // Glitch owns the shared context for the rest of the editor session.
    if (mode === "classic") return () => controls.dispose();
  }, [controls, mode]);

  return <div className="sg-sound-previews" role="group" aria-label="Glitch sound previews">
    {previews.map(({ id, label, bars }) => (
      <button type="button" key={id} className="ui-focus" aria-label={"Preview " + label + " sound"}
        onClick={() => controls.previewSignature(id)}>
        <span><IconPlayerPlayFilled aria-hidden size={12} />{label}</span>
        <svg viewBox="0 0 73 20" aria-hidden="true" focusable="false">
          <path d={bars} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" />
        </svg>
      </button>
    ))}
  </div>;
}

export function ControlPreferences() {
  const native = isDesktopApp();
  const ui = useContext(InterfaceContext)!;
  const [options, setOptions] = useState(() => ui.controls.options);
  const [tips, changeTips] = useState(tooltipTiming);
  function feedback(key: keyof typeof options, next: boolean) {
    const updated = { ...options, [key]: next };
    ui.controls.setOptions(updated);
    setOptions(updated);
    if (next && key === "haptics") ui.controls.play("tick");
  }
  return <>
    <section className="sg-pref-group">
      <h4>Glitch</h4>
      <Switch title="Control sounds" detail="Hear clicks, slider ticks and the sounds of editing in Glitch."
        checked={options.sound} change={value => feedback("sound", value)} />
      {options.sound && <SoundPreviews />}
      {native && <Switch title="Trackpad haptics" detail="Feel a tap at the centre of a slider on supported trackpads."
        checked={options.haptics} change={value => feedback("haptics", value)} />}
      <Switch title="Neutral workspace" detail="Remove colour from the tools while judging a photo."
        checked={ui.neutral} change={ui.setNeutral} />
    </section>
    <section className="sg-pref-group">
      <h4>Both interfaces</h4>
      <Preference name="reduceMotion" title="Reduce motion" detail={native
        ? "Skip the iris and simplify First Light. Your Mac’s Reduce Motion setting always takes priority."
        : "Skip the iris when switching interfaces. Silvergrain also respects your device’s reduced motion setting."} />
      <label className="sg-pref-row">
        <span>Tooltips<small>Choose how soon hints appear on hover.</small></span>
        <select aria-label="Tooltips" value={tips} onChange={event => {
          const next = event.target.value as Tips;
          changeTips(next);
          setTooltipTiming(next);
        }}>
          <option value="quick">Quick</option><option value="standard">Standard</option>
          <option value="slow">Slow</option><option value="off">Off</option>
        </select>
      </label>
    </section>
  </>;
}

export type HelpTarget = "guide" | "film" | "shortcuts" | "news";

export function LearningPreferences({ open }: { open: (target: HelpTarget) => void }) {
  const native = isDesktopApp();
  const actions = [
    ["guide", "Open Guide", IconBook2], ["shortcuts", "Keyboard shortcuts", IconKeyboard],
    ["film", "Replay First Light", IconPlayerPlay], ["news", "What’s new", IconVersions],
  ] as const;
  return <>
    <section className="sg-pref-group">
      <h4>Reading</h4>
      <Preference name="largerLessons" title="Larger text" detail="Increase the type size in lessons and the chapter list." />
      <Preference name="resumeLesson" title="Resume the last lesson" detail="Open the Guide where you left off. Pinned practice keeps its own place." />
    </section>
    {native && <section className="sg-pref-group">
      <h4>First Light</h4>
      <Preference name="firstLightSound" title="Play the soundtrack" detail="Music and sound effects for the opening film." />
    </section>}
    <div className="sg-pref-jumps">{actions.filter(([id]) => native || id === "guide" || id === "shortcuts").map(([id, label, Icon]) =>
      <button type="button" className="sg-pref-action" key={id} onClick={() => open(id)}>
        <Icon size={17} aria-hidden />{label}<IconArrowUpRight size={15} aria-hidden />
      </button>)}</div>
  </>;
}
