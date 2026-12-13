"use client";

import React, { useState } from "react";
import { IconChevronDown, IconCrop } from "@tabler/icons-react";
import { Section, SubHeading } from "../../ui/Section";
import { Button, Switch } from "../../ui/Controls";
import { Param, type Develop, type DevelopKey } from "./useDevelop";
import { PERCENT } from "../../ui/sliderValues";
import { isDesktopApp } from "../../lib/platform";
import { useShell } from "../shell/useShell";
import { useCrop } from "../crop/useCrop";

interface SectionProps {
  dev: Develop;
  open: boolean;
  onToggle: (solo: boolean) => void;
}

/** Progressive disclosure for precision controls. */
export function More({ children, label = "More" }: { children: React.ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="ui-focus flex h-6 items-center gap-1 rounded-[6px] px-1 text-[11px] font-medium text-[var(--ui-text-3)] transition-colors hover:text-[var(--ui-text-2)]"
      >
        {open ? "Less" : label}
        <IconChevronDown size={12} stroke={2} className="transition-transform duration-200" style={{ transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && <div className="animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </div>
  );
}

export const DETAIL_KEYS: readonly DevelopKey[] = ["noiseReduction", "sharpness"];

export function DetailSection({ dev, open, onToggle }: SectionProps) {
  const shell = useShell();
  return (
    <Section title="Detail" open={open} onToggle={onToggle} modified={!dev.isDefault(DETAIL_KEYS)} onReset={() => dev.reset(DETAIL_KEYS, "Reset Detail")}>
      {!dev.local && isDesktopApp() && navigator.platform.startsWith("Mac") && <>
        <Switch label="Extended range preview" checked={shell.extended} onChange={shell.setExtended}
          hint="Use a linear 16-bit Metal surface for wide colour and HDR highlights. Turn it off to check the SDR result."/>
        {shell.extended && <p className="mb-2 text-[11px] text-[var(--ui-text-3)]">Requires a compatible display and Metal. Inspection overlays, double exposure and Creative Effects use SDR.</p>}
      </>}
      <Switch label="Focus peaking" shortcut="P" checked={shell.focusPeaking} onChange={shell.setFocusPeaking}
        hint="Highlights high-contrast edges in mint. Press P to toggle this preview. It stays out of your export." />
      {shell.focusPeaking && (
        <p className="mb-2 text-[11px] leading-relaxed text-[var(--ui-text-3)]">
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#00ffdb]" aria-hidden />
          Mint marks strong edges. Press Z to check at 100%.
        </p>
      )}
      <Param dev={dev} k="noiseReduction" label="Noise reduction" min={0} max={1}
        hint="Smooths fine speckles while protecting edges. Check at 100% so you can see how much texture remains." />
      <Param dev={dev} k="sharpness" label="Sharpening" min={0} max={1}
        hint="Makes fine edges crisper. Check at 100% to avoid bright halos." />
    </Section>
  );
}

export const GEOMETRY_KEYS: readonly DevelopKey[] = ["zoom", "lensDistortion", "keystoneV", "keystoneH", "anamorphicDistortion"];

export function GeometrySection({ dev, open, onToggle }: SectionProps) {
  const crop = useCrop();
  return (
    <Section title="Geometry" open={open} onToggle={onToggle} modified={!dev.isDefault(GEOMETRY_KEYS)} onReset={() => dev.reset(GEOMETRY_KEYS, "Reset Geometry")}>
      <Button className="mb-2 w-full" icon={<IconCrop size={15} />} onClick={crop.open}>Open Crop &amp; Straighten</Button>
      <Param dev={dev} k="zoom" label="Scale" min={1} max={3} defaultValue={1} step={0.01}
        display={PERCENT}
        hint="Enlarges the photo to hide empty corners after straightening or perspective fixes." />
      <SubHeading>Lens & perspective</SubHeading>
      <Param dev={dev} k="lensDistortion" label="Distortion" min={-0.5} max={0.5} display={{ scale: 200, signed: true }}
        hint="Corrects barrel (−) or pincushion (+) bending of straight lines near the edges." />
      <Param dev={dev} k="keystoneV" label="Vertical" min={-0.5} max={0.5} display={{ scale: 200, signed: true }}
        hint="Straightens converging verticals, such as buildings shot from below." />
      <Param dev={dev} k="keystoneH" label="Horizontal" min={-0.5} max={0.5} display={{ scale: 200, signed: true }}
        hint="Corrects sideways perspective when the camera wasn't square to the subject." />
      <More>
        <Param dev={dev} k="anamorphicDistortion" label="Anamorphic squeeze" min={0} max={1}
          hint="Stretches the frame horizontally like an anamorphic cinema lens." />
      </More>
    </Section>
  );
}

export const EFFECTS_KEYS: readonly DevelopKey[] = [
  "vignette", "grain", "halation", "halationThreshold", "halationRadius", "bloom", "bloomThreshold", "bloomRadius",
  "anamorphicStreaks", "aberration", "filmBorder", "filmBorderStrength",
  "godLightStrength", "godLightX", "godLightY", "godLightColorR", "godLightColorG", "godLightColorB", "godLightSpecular", "godLightRim", "godLightFalloff",
];

const LIGHT_COLORS = [
  { id: "warm", label: "Warm", rgb: [1, 0.85, 0.7] },
  { id: "neutral", label: "Neutral", rgb: [1, 1, 1] },
  { id: "cool", label: "Cool", rgb: [0.8, 0.9, 1] },
] as const;

export function EffectsSection({ dev, open, onToggle }: SectionProps) {
  const v = dev.values;
  const lightColor = LIGHT_COLORS.find((color) => color.rgb[0] === v.godLightColorR && color.rgb[1] === v.godLightColorG && color.rgb[2] === v.godLightColorB)?.id;
  const halationInactive = (v.halation ?? 0) <= 0;
  const bloomInactive = (v.bloom ?? 0) <= 0;
  return (
    <Section title="Effects" open={open} onToggle={onToggle} modified={!dev.isDefault(EFFECTS_KEYS)} onReset={() => dev.reset(EFFECTS_KEYS, "Reset Effects")}>
      <Param dev={dev} k="vignette" label="Vignette" min={0} max={1}
        hint="Darkens the corners to draw the eye toward the center." />
      <Param dev={dev} k="grain" label="Grain" min={0} max={0.5} display={{ scale: 200 }}
        hint="Adds a fixed grain pattern. Check it at 100% in Preview export." />

      <SubHeading>Glow</SubHeading>
      <Param dev={dev} k="halation" label="Halation" min={0} max={2} display={{ scale: 50 }}
        hint="The red-orange glow film gets around bright lights, from light bouncing inside the film." />
      {dev.supports("halation") && dev.supports("halationRadius") && dev.supports("halationThreshold") && (
        <div role="group" aria-label="Halation profiles" className="mb-2 grid grid-cols-3 gap-1">
          {([["Fine rim", 0.62, 0.58, 0.76], ["Cinema", 0.96, 1.24, 0.66], ["Ember", 1.22, 2.15, 0.55]] as const)
            .map(([label, halation, halationRadius, halationThreshold]) => (
              <button key={label} type="button" onClick={() => dev.patch({ halation, halationRadius, halationThreshold }, "Halation · " + label)}
                aria-pressed={v.halation === halation && v.halationRadius === halationRadius && v.halationThreshold === halationThreshold}
                className="ui-focus h-7 rounded-md bg-[var(--ui-control)] text-[11px] text-[var(--ui-text-2)] hover:text-[var(--ui-text)] aria-pressed:bg-[var(--ui-accent-soft)]">{label}</button>
            ))}
        </div>
      )}
      <Param dev={dev} k="bloom" label="Bloom" min={0} max={1}
        hint="A soft, dreamy glow around the brightest parts of the photo." />
      <More>
        <Param dev={dev} k="halationThreshold" label="Halation threshold" min={0} max={1} defaultValue={0.7}
          disabled={halationInactive} disabledHint="Raise Halation above 0 first" showDisabledCaption={false}
          hint="How bright a highlight must be before it starts to glow." />
        <Param dev={dev} k="halationRadius" label="Halation spread" min={0} max={3} defaultValue={1} step={0.01}
          disabled={halationInactive} disabledHint="Raise Halation above 0 first"
          hint="How far the halation glow spreads." />
        <Param dev={dev} k="bloomThreshold" label="Bloom threshold" min={0} max={1} defaultValue={0.8}
          disabled={bloomInactive} disabledHint="Raise Bloom above 0 first" showDisabledCaption={false}
          hint="How bright a highlight must be before it starts to bloom." />
        <Param dev={dev} k="bloomRadius" label="Bloom spread" min={0} max={3} defaultValue={1} step={0.01}
          disabled={bloomInactive} disabledHint="Raise Bloom above 0 first"
          hint="How far the bloom glow spreads." />
      </More>

      <SubHeading>Lens character</SubHeading>
      <Param dev={dev} k="anamorphicStreaks" label="Anamorphic streaks" min={0} max={1}
        hint="Horizontal blue flare lines through bright lights, like a cinema lens." />
      <Param dev={dev} k="aberration" label="Color fringing" min={0} max={0.02} step={0.0005} display={{ scale: 5000 }}
        hint="Separates red and blue at the edges while keeping the centre aligned." />
      <Switch label="Film border" checked={Boolean(v.filmBorder)} onChange={(value) => dev.set("filmBorder", value, "Film Border")}
        hint="Frames the photo with a scanned-negative style border." />

      {v.filmBorder && <Param dev={dev} k="filmBorderStrength" label="Border opacity" min={0} max={1} defaultValue={1} display={PERCENT}
        hint="Fade the black frame to reveal more of the photo underneath." />}

      <SubHeading>Light beam</SubHeading>
      <Param dev={dev} k="godLightStrength" label="Strength" min={0} max={1}
        hint="Adds a soft directional beam of light, like sun through a window." />
      {v.godLightStrength > 0 && (
        <More label="Position & color">
          <Param dev={dev} k="godLightX" label="Position X" min={0} max={1} defaultValue={0.5} />
          <Param dev={dev} k="godLightY" label="Position Y" min={0} max={1} defaultValue={0.5} />
          <Param dev={dev} k="godLightFalloff" label="Falloff" min={0} max={3} defaultValue={1} step={0.01} />
          <Param dev={dev} k="godLightSpecular" label="Shine" min={0} max={1} />
          <Param dev={dev} k="godLightRim" label="Rim glow" min={0} max={1} />
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {LIGHT_COLORS.map((color) => (
              <button
                key={color.id}
                type="button"
                aria-pressed={lightColor === color.id}
                onClick={() => dev.patch({ godLightColorR: color.rgb[0], godLightColorG: color.rgb[1], godLightColorB: color.rgb[2] }, "Light Color")}
                className={`ui-focus flex h-7 items-center justify-center gap-1.5 rounded-[7px] text-[11.5px] transition-colors ${lightColor === color.id ? "bg-white/[0.1] text-[var(--ui-text)]" : "text-[var(--ui-text-2)] hover:bg-white/[0.05]"}`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: `rgb(${color.rgb.map((c) => Math.round(c * 255)).join(" ")})` }} />
                {color.label}
              </button>
            ))}
          </div>
        </More>
      )}
    </Section>
  );
}

export const FILM_RESPONSE_KEYS: readonly DevelopKey[] = ["filmToeStrength", "filmShoulderStrength", "filmGamma", "colorCrossover", "lumaDesat"];

export function FilmResponseSection({ dev, open, onToggle }: SectionProps) {
  return (
    <Section title="Film Response" open={open} onToggle={onToggle} modified={!dev.isDefault(FILM_RESPONSE_KEYS)} onReset={() => dev.reset(FILM_RESPONSE_KEYS, "Reset Film Response")}>
      <p className="mb-2 text-[11.5px] leading-relaxed text-[var(--ui-text-3)]">
        Shape tones the way film does: soft toes, gentle shoulders, and color that shifts with brightness.
      </p>
      <Param dev={dev} k="filmToeStrength" label="Toe" min={0} max={1}
        hint="Softens how shadows fall into black, like film's toe." />
      <Param dev={dev} k="filmShoulderStrength" label="Shoulder" min={0} max={1}
        hint="Rolls highlights off gently instead of clipping, like film's shoulder." />
      <Param dev={dev} k="filmGamma" label="Density" min={0.5} max={1.5} defaultValue={1} step={0.01}
        hint="Overall film density curve. Above 1 is denser and moodier; below 1 is lighter and flatter." />
      <Param dev={dev} k="colorCrossover" label="Color crossover" min={0} max={1}
        hint="Cool shadows and warm highlights, as in cross-processed film." />
      <Param dev={dev} k="lumaDesat" label="Tonal desaturation" min={0} max={1}
        hint="Lets color fade in deep shadows and bright highlights, as on film." />
    </Section>
  );
}
