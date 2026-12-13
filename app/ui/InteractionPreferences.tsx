import { useContext, useState } from "react";
import { IconArrowUpRight, IconBook2, IconKeyboard, IconPlayerPlay, IconVersions } from "@tabler/icons-react";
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

export function ControlPreferences() {
  const ui = useContext(InterfaceContext)!;
  const [options, setOptions] = useState(() => ui.controls.options);
  const [tips, changeTips] = useState(tooltipTiming);
  function feedback(key: keyof typeof options, next: boolean) {
    const updated = { ...options, [key]: next };
    ui.controls.setOptions(updated);
    setOptions(updated);
    if (next) ui.controls.play(key === "sound" ? "rocker" : "tick");
  }
  return <>
    <section className="sg-pref-group">
      <h4>Glitch</h4>
      <Switch title="Control sounds" detail="Hear keys click and sliders cross their starting point."
        checked={options.sound} change={value => feedback("sound", value)} />
      <Switch title="Trackpad haptics" detail="Feel a tap at the centre of a slider on supported trackpads."
        checked={options.haptics} change={value => feedback("haptics", value)} />
      <Switch title="Neutral workspace" detail="Remove colour from the tools while judging a photo."
        checked={ui.neutral} change={ui.setNeutral} />
    </section>
    <section className="sg-pref-group">
      <h4>Both interfaces</h4>
      <Preference name="reduceMotion" title="Reduce motion" detail="Skip the iris and simplify First Light. Your Mac’s Reduce Motion setting always takes priority." />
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
    <section className="sg-pref-group">
      <h4>First Light</h4>
      <Preference name="firstLightSound" title="Play the soundtrack" detail="Music and sound effects for the opening film." />
    </section>
    <div className="sg-pref-jumps">{actions.map(([id, label, Icon]) =>
      <button type="button" className="sg-pref-action" key={id} onClick={() => open(id)}>
        <Icon size={17} aria-hidden />{label}<IconArrowUpRight size={15} aria-hidden />
      </button>)}</div>
  </>;
}
