"use client";

import { useEffect, useMemo } from "react";
import { IconArrowsShuffle } from "@tabler/icons-react";
import { DevSlider } from "../../ui/DevSlider";
import { PERCENT } from "../../ui/sliderValues";
import { useEditorState } from "../hooks/useEditorState";
import { TaskThumbnail, TaskThumbnails } from "../shell/TaskThumbnail";
import { useShell } from "../shell/useShell";
import { adjustDial, PHOTO_FAMILIES, withStyle } from "./photography";
import { NEUTRAL_TUNING, type CreativeEffect } from "./settings";

interface Props {
  layer: CreativeEffect;
  change: (patch: Partial<CreativeEffect>, label: string) => void;
}

function matches(layer: CreativeEffect, candidate: CreativeEffect) {
  return (["size", "angle", "phase", "detail", "light", "shadow"] as const)
    .every(key => layer[key] === candidate[key]) &&
    (layer.tuning ?? NEUTRAL_TUNING).every((v, i) => v === candidate.tuning?.[i]);
}

export function StyleStrip({ layer, change }: Props) {
  const family = PHOTO_FAMILIES[layer.effect];
  const { settings } = useEditorState();
  const { setPreview } = useShell();
  const options = useMemo(() => {
    if (!family) return [];
    return [{ name: "Base", values: {} }, ...family.styles].map(choice => {
      const next = withStyle(layer, choice);
      const creativeEffects = settings.creativeEffects.map(item => item.id === layer.id ? next : item);
      return { name: choice.name, layer: next, preview: { ...settings, creativeEffects } };
    });
  }, [family, layer, settings]);
  useEffect(() => () => {
    if (options.length) setPreview(current => options.some(option => option.preview === current) ? null : current);
  }, [options, setPreview]);

  if (!family) return null;
  return (
    <TaskThumbnails bothInterfaces>
      <div className="sg-style-strip mb-2 grid grid-cols-4 gap-1" role="group" aria-label="Photo styles">
        {options.map(option => {
          const end = () => setPreview(current => current === option.preview ? null : current);
          return (
            <button type="button" key={option.name} aria-pressed={matches(layer, option.layer)}
              className="ui-focus min-w-0 rounded-md p-0.5 text-[10px] font-medium text-[var(--ui-text-2)] hover:bg-[var(--ui-accent-soft)] aria-pressed:text-[var(--ui-text)]"
              onPointerEnter={event => { if (event.pointerType !== "touch") setPreview(option.preview); }}
              onPointerLeave={end}
              onFocus={event => { if (event.currentTarget.matches(":focus-visible")) setPreview(option.preview); }}
              onBlur={end}
              onClick={() => { end(); change(option.layer, option.name); }}>
              <TaskThumbnail eager settings={option.preview} />
              <span className="mt-1 block truncate">{option.name}</span>
            </button>
          );
        })}
      </div>
    </TaskThumbnails>
  );
}

export function PhotoDials({ layer, change }: Props) {
  const family = PHOTO_FAMILIES[layer.effect];
  if (!family) return null;
  const shuffled = layer.effect === "grunge" || layer.effect === "retrolux";
  return <>
    {shuffled && (
      <button type="button" className="ui-focus my-1 flex items-center gap-1 rounded-md px-1 py-1 text-[11px] text-[var(--ui-text-2)]"
        onClick={() => change({ phase: (layer.phase + .38197) % 1, angle: (layer.angle + 317.5) % 360 - 180 }, "Shuffle texture")}>
        <IconArrowsShuffle size={14} />Shuffle texture
      </button>
    )}
    <details className="my-1">
      <summary className="ui-focus cursor-pointer rounded py-1 text-[11px] font-medium text-[var(--ui-text-2)]">Fine tune</summary>
      {family.dials.map(({ label, hint, min }, i) => (
        <DevSlider key={label} label={label} hint={hint} min={min} max={1} step={0.01} defaultValue={0}
          value={layer.tuning?.[i] ?? 0} display={{ ...PERCENT, signed: min < 0 }}
          onChange={v => change({ tuning: adjustDial(layer, i, v) }, label)} />
      ))}
    </details>
  </>;
}
