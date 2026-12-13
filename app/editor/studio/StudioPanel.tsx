"use client";
import { ANGLE, PERCENT } from "../../ui/sliderValues";

import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { IconBrush, IconBook2, IconMovie, IconPhotoPlus, IconPlayerPlay } from "@tabler/icons-react";
import { FeedbackContext } from "../../ui/Interface";
import { TaskThumbnail, TaskThumbnails } from "../shell/TaskThumbnail";
import { exposureTexture } from "./exposureAsset";
import { Button, Segmented } from "../../ui/Controls";
import { DevSlider } from "../../ui/DevSlider";
import { createMaskComponent } from "../../lib/maskGeometry";
import type { AdjustmentLayer, EditorSettings } from "../../types/editor";
import { aurora, firebird } from "../../lib/samplePhotos";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "../shell/useShell";
import { useSwitchRightMode } from "../shell/useSwitchRightMode";
import { createEffect } from "../effects/settings";
import { frameSettings } from "../render/videoExport";
import { EXPOSURE_BLENDS, DEFAULT_STOCK, normalizeStock, type FilmStock, type SecondExposure } from "./model";

export const STUDIO_TOOLS = [
  { id: "motion", label: "Motion" },
  { id: "exposure", label: "Exposure" },
  { id: "stock", label: "Film" },
] as const;
export type StudioTool = (typeof STUDIO_TOOLS)[number]["id"];

const field = "ui-focus w-full min-w-0 rounded-md border border-[var(--ui-line)] bg-[var(--ui-panel)] px-2 py-1.5 text-xs text-[var(--ui-text)]";
const note = "text-xs leading-relaxed text-[var(--ui-text-2)]";
const STORAGE = "etch:film-stocks:1";

type StockTuning = Pick<EditorSettings, "grain" | "halation" | "halationRadius" | "halationThreshold" | "filmGamma">;
interface SavedStock { stock: FilmStock; tuning: StockTuning }

function stockTuning(settings: EditorSettings): StockTuning {
  const { grain, halation, halationRadius, halationThreshold, filmGamma } = settings;
  return { grain, halation, halationRadius, halationThreshold, filmGamma };
}

function savedStocks(): SavedStock[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE) ?? "[]");
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      const stock = normalizeStock(entry?.stock);
      const tuning = entry?.tuning;
      return stock && tuning && ["grain", "halation", "halationRadius", "halationThreshold", "filmGamma"]
        .every((key) => typeof tuning[key] === "number" && Number.isFinite(tuning[key]))
        ? [{ stock, tuning: stockTuning(tuning) }] : [];
    });
  } catch { return []; }
}

/** The second source is embedded in the project. Its original object URL has already been released. */
function SourcePair({ image, name, exposure }: { image: string; name: string; exposure: SecondExposure }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const source = exposureTexture(exposure.assetId)?.image as HTMLImageElement | undefined;
    if (!canvas || !source) return;
    const scale = Math.min(1, 320 / Math.max(source.width, source.height));
    canvas.width = Math.max(1, Math.round(source.width * scale));
    canvas.height = Math.max(1, Math.round(source.height * scale));
    canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  }, [exposure.assetId]);
  return <div className="sg-source-pair">
    <figure>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt="" />
      <figcaption>{name}</figcaption>
    </figure>
    <span aria-hidden>+</span>
    <figure>
      <canvas ref={ref} aria-hidden />
      <figcaption>{exposure.name}</figcaption>
    </figure>
  </div>;
}

function StockSamples({ settings }: { settings: EditorSettings }) {
  const baseline = useMemo(() => ({ ...settings, filmStock: null, grain: 0, halation: 0, filmGamma: 1 }), [settings]);
  return <TaskThumbnails>
    <div className="sg-source-pair">
      <figure><TaskThumbnail settings={baseline} /><figcaption>Neutral grain and response</figcaption></figure>
      <figure><TaskThumbnail settings={settings} /><figcaption>{settings.filmStock?.name || "Custom stock"}</figcaption></figure>
    </div>
  </TaskThumbnails>;
}

export function StudioPanel({ tool, setTool, openGuide, exposureOnly }: {
  exposureOnly?: boolean;
  tool: StudioTool;
  setTool: (tool: StudioTool) => void;
  openGuide: (tool: StudioTool) => void;
}) {
  const personality = useContext(FeedbackContext);
  const { settings, imageName, imageSrc, updateSettings, setActivePlateId, setBrushErasing, importSecondExposure } = useEditorState();
  const shell = useShell();
  const switchMode = useSwitchRightMode();
  const [playing, setPlaying] = useState(false);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [stocks, setStocks] = useState(savedStocks);
  const file = useRef<HTMLInputElement>(null);
  const preview = useRef(shell.setPreview);
  useEffect(() => { preview.current = shell.setPreview; }, [shell.setPreview]);

  const motion = settings.creativeEffects.find((effect) => effect.effect === "ripple" && effect.id.startsWith("motion-"));
  const exposure = settings.secondExposure;
  const stock = settings.filmStock;
  const availableMaskIds = new Set(settings.masks.map((mask) => mask.id));
  const masks = settings.adjustmentLayers.filter((plate) => plate.maskIds.some((id) => availableMaskIds.has(id)));
  const motionPlate = masks.find((plate) => plate.id === motion?.maskPlateId);
  const motionMask = motionPlate?.maskIds.find((id) => availableMaskIds.has(id));
  const motionEnabled = Boolean(motion?.enabled && motion.opacity > 0);
  const exposurePlate = masks.find((plate) => plate.id === exposure?.maskPlateId);
  const exposureMask = exposurePlate?.maskIds.find((id) => availableMaskIds.has(id));

  useEffect(() => {
    if (!playing || tool !== "motion" || !motionMask || !motionEnabled) return;
    const start = performance.now();
    let frame = 0;
    let previous = -1;
    let transient: EditorSettings | null = null;
    const tick = (time: number) => {
      const index = Math.floor((time - start) / (1000 / 24));
      if (previous !== index) {
        previous = index;
        transient = frameSettings(settings, ((time - start) % 5000) / 5000);
        preview.current(transient);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      if (transient) preview.current((current) => current === transient ? null : current);
    };
  }, [playing, motionMask, motionEnabled, settings, tool]);

  const activateMask = (plate: AdjustmentLayer, firstMask: string) => {
    setPlaying(false);
    switchMode("masks");
    setActivePlateId(plate.id);
    setBrushErasing(false);
    shell.setShowMaskOverlay(true);
    shell.setSelectedComponentId(firstMask);
  };

  const newBrush = (kind: "motion" | "exposure") => {
    const mask = createMaskComponent("brush");
    const id = crypto.randomUUID();
    const plate: AdjustmentLayer = {
      id: `studio-${id}`, name: kind === "motion" ? "Motion area" : "Exposure area", maskIds: [mask.id],
      opacity: 1, blendMode: "normal", params: {},
    };
    updateSettings((previous) => ({
      masks: [...previous.masks, mask],
      adjustmentLayers: [...previous.adjustmentLayers, plate],
      ...(kind === "motion" ? {
        creativeEffects: [
          ...previous.creativeEffects.filter((event) => !event.id.startsWith("motion-")),
          { ...(motion ?? createEffect("ripple", `motion-${id}`)), maskPlateId: plate.id },
        ],
      } : { secondExposure: exposure ? { ...exposure, luminance: null, maskPlateId: plate.id } : null }),
    }), kind === "motion" ? "Create Motion Print" : "Mask Second Exposure");
    activateMask(plate, mask.id);
  };

  const adjustMotion = (parameters: Partial<NonNullable<typeof motion>>) => {
    if (motion) updateSettings({ creativeEffects: settings.creativeEffects.map((layer) => layer.id === motion.id ? { ...layer, ...parameters } : layer) }, "Adjust Motion Print");
  };
  const adjustExposure = (values: Partial<SecondExposure>) => {
    if (exposure) updateSettings({ secondExposure: { ...exposure, ...values } }, "Adjust Second Exposure");
  };
  const adjustStock = (values: Partial<FilmStock>) => {
    if (stock) updateSettings({ filmStock: { ...stock, ...values } }, "Tune Film Stock");
  };
  const loadPhoto = async (pick: File | "practice") => {
    setLoading(true);
    setStatus("");
    try {
      let image: File;
      if (pick === "practice") {
        const sample = imageName === aurora.name ? firebird : aurora;
        const response = await fetch(sample.photo);
        if (!response.ok) throw new Error("The practice photo could not be opened.");
        const bytes = await response.blob();
        image = new File([bytes], sample.name, { type: sample.mime });
      } else image = pick;
      await importSecondExposure(image);
    }
    catch (error) { setStatus(error instanceof Error ? error.message : String(error)); }
    finally { setLoading(false); }
  };
  const saveStock = () => {
    if (!stock) return;
    const name = stock.name.trim();
    if (!name) { setStatus("Name this stock first."); return; }
    try {
      const next = [...savedStocks().filter((item) => item.stock.name !== name), { stock: { ...stock, name }, tuning: stockTuning(settings) }];
      localStorage.setItem(STORAGE, JSON.stringify(next));
      setStocks(next);
      setStatus(`Saved ${name}.`);
    } catch { setStatus("Silvergrain could not save this stock to local storage."); }
  };

  return (
    <section className="sg-studio ui-scroll flex h-full flex-col gap-5 overflow-y-auto p-3.5 [&>*]:shrink-0" aria-label="Creative Studio">
      {!exposureOnly && <Segmented label="Creative studio tools" value={tool} onChange={(value) => { setTool(value); setPlaying(false); setStatus(""); }} options={STUDIO_TOOLS} />}
      {tool === "motion" && <>
        <div>
          <h2 className="text-base font-semibold">Motion Prints</h2>
          <p className={note}>Paint the part of the photo you want to ripple.</p>
        </div>
        {!motionPlate || !motionMask ? <Button variant="primary" icon={<IconBrush size={16} />} onClick={() => newBrush("motion")}>Paint motion</Button> : <>
          <Button icon={<IconBrush size={16} />} onClick={() => activateMask(motionPlate, motionMask)}>Edit motion mask</Button>
          {motion && <div className="space-y-3">
            <DevSlider label="Strength" value={motion.detail} min={0} max={1} defaultValue={0.5} onChange={(detail) => adjustMotion({ detail })} display={PERCENT} />
            <DevSlider label="Ripple size" value={motion.size} min={1} max={120} defaultValue={12} onChange={(size) => adjustMotion({ size })} />
            <DevSlider label="Phase" value={motion.phase} min={0} max={1} onChange={(phase) => adjustMotion({ phase })} display={PERCENT} />
          </div>}
          <div className="grid gap-2">
            {!motionEnabled && <p className={note}>Enable Ripple and raise its opacity in Effects to preview this Motion Print.</p>}
            <Button icon={<IconPlayerPlay size={15} />} disabled={!motionEnabled} onClick={() => { shell.setShowMaskOverlay(false); setPlaying(!playing); }}>{playing && motionEnabled ? "Stop preview" : "Preview loop"}</Button>
            <Button variant="primary" icon={<IconMovie size={16} />} disabled={!motionEnabled} onClick={() => { setPlaying(false); shell.setVideoExportOpen(true); }}>Export MP4</Button>
            <Button variant="ghost" onClick={() => { setPlaying(false); updateSettings({ creativeEffects: settings.creativeEffects.filter((item) => item.id !== motion?.id) }, "Remove Motion Print"); }}>Remove motion</Button>
          </div>
        </>}
      </>}
      {tool === "exposure" && <>
        <div>
          <h2 className="text-base font-semibold">Double Exposure</h2>
          <p className={note}>Fit a second photograph over the current frame.</p>
        </div>
        {personality && exposure && imageSrc && <SourcePair image={imageSrc} name={imageName} exposure={exposure} />}
        <input ref={file} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => {
          const image = event.target.files?.[0];
          event.target.value = "";
          if (image) void loadPhoto(image);
        }} />
        <Button variant={exposure ? "secondary" : "primary"} icon={<IconPhotoPlus size={16} />} onClick={() => file.current?.click()} disabled={loading}>
          {loading ? "Preparing photo…" : exposure ? "Replace second photo" : "Add second photo"}
        </Button>
        {!exposure && <Button variant="ghost" onClick={() => void loadPhoto("practice")} disabled={loading}>Use practice overlay</Button>}
        {exposure && <>
          {!personality && <span title={exposure.name} className="truncate text-xs text-[var(--ui-text-2)]">{exposure.name}</span>}
          <label className={note}>Blend mode
            <select value={exposure.blend} className={field} onChange={(event) => adjustExposure({ blend: event.target.value as SecondExposure["blend"] })}>
              {EXPOSURE_BLENDS.map(mode =>
                <option key={mode} value={mode}>{mode[0].toUpperCase() + mode.slice(1)}</option>)}
            </select>
          </label>
          <div className="space-y-3">
            <DevSlider label="Opacity" value={exposure.opacity} defaultValue={0.6} min={0} max={1} onChange={(opacity) => adjustExposure({ opacity })} display={PERCENT} />
            <DevSlider label="Scale" value={exposure.scale} defaultValue={1} min={0.25} max={4} onChange={(scale) => adjustExposure({ scale })} display={PERCENT} />
            <DevSlider label="Move horizontally" value={exposure.x} min={-1} max={1} onChange={(x) => adjustExposure({ x })} display={PERCENT} />
            <DevSlider label="Move vertically" value={exposure.y} min={-1} max={1} onChange={(y) => adjustExposure({ y })} display={PERCENT} />
            <DevSlider label="Rotation" value={exposure.angle} min={-180} max={180} onChange={(angle) => adjustExposure({ angle })} display={ANGLE} />
          </div>
          <label className={note}>Blend area
            <select className={field} value={exposure.maskPlateId ?? (exposure.luminance !== null ? "light" : "frame")} onChange={(event) => {
              const value = event.target.value;
              adjustExposure({ maskPlateId: value === "frame" || value === "light" ? null : value, luminance: value === "light" ? 0.5 : null });
            }}>
              <option value="frame">Whole photo</option><option value="light">Luminance</option>
              {exposure.maskPlateId && !exposurePlate && <option value={exposure.maskPlateId} disabled>Mask removed</option>}
              {masks.map((plate) => <option value={plate.id} key={plate.id}>{plate.name}</option>)}
            </select>
          </label>
          {exposure.luminance !== null && <div className="space-y-3">
            <DevSlider label="Brightness threshold" value={exposure.luminance} defaultValue={0.5} min={0} max={1} onChange={(luminance) => adjustExposure({ luminance })} display={PERCENT} />
            <DevSlider label="Luminance feather" value={exposure.feather} defaultValue={0.2} min={0.01} max={1} onChange={(feather) => adjustExposure({ feather })} display={PERCENT} />
          </div>}
          <Button icon={<IconBrush size={15} />} onClick={() => {
            if (exposurePlate && exposureMask) activateMask(exposurePlate, exposureMask);
            else newBrush("exposure");
          }}>{exposureMask ? "Edit exposure mask" : "Paint exposure mask"}</Button>
          <Button variant="ghost" onClick={() => updateSettings({ secondExposure: null }, "Remove Second Exposure")}>Remove second photo</Button>
        </>}
      </>}
      {tool === "stock" && <>
        <div>
          <h2 className="text-base font-semibold">Film Stock</h2>
          <p className={note}>Shape grain, halation, and how color responds across tones.</p>
        </div>
        {personality && stock && <StockSamples settings={settings} />}
        {stocks.length > 0 && <label className={note}>Saved stocks
          <select value="" className={field} onChange={(event) => {
            const match = stocks.find((item) => item.stock.name === event.target.value);
            if (match) { updateSettings({ ...match.tuning, filmStock: match.stock }, `Apply Stock: ${match.stock.name}`); setStatus(`Applied ${match.stock.name}.`); }
          }}>
            <option value="">Choose a stock</option>
            {stocks.map((item) => <option key={item.stock.name}>{item.stock.name}</option>)}
          </select>
        </label>}
        {!stock ? <Button variant="primary" onClick={() => updateSettings({ filmStock: DEFAULT_STOCK, grain: 0.2, halation: 0.18 }, "Create Film Stock")}>Create a stock</Button> : <>
          <label className={note}>Stock name
            <input className={field} value={stock.name} maxLength={64} onChange={(event) => adjustStock({ name: event.target.value })} />
          </label>
          <div className="space-y-3">
            <DevSlider label="Grain amount" value={settings.grain} min={0} max={1} onChange={(grain) => updateSettings({ grain }, "Grain Amount")} display={PERCENT} />
            <DevSlider label="Shadow grain" value={stock.shadowGrain} defaultValue={0.7} min={0} max={1} onChange={(shadowGrain) => adjustStock({ shadowGrain })} display={PERCENT} />
            <DevSlider label="Highlight grain" value={stock.highlightGrain} defaultValue={0.16} min={0} max={1} onChange={(highlightGrain) => adjustStock({ highlightGrain })} display={PERCENT} />
            <DevSlider label="Halation strength" value={settings.halation} min={0} max={1} onChange={(halation) => updateSettings({ halation }, "Halation Strength")} display={PERCENT} />
            <DevSlider label="Halation threshold" value={settings.halationThreshold} defaultValue={0.7} min={0} max={1} onChange={(halationThreshold) => updateSettings({ halationThreshold }, "Halation Threshold")} display={PERCENT} />
            <DevSlider label="Halation spread" value={settings.halationRadius} defaultValue={1} min={0.1} max={4} onChange={(halationRadius) => updateSettings({ halationRadius }, "Halation Spread")} />
            <DevSlider label="Exposure color shift" value={stock.exposureShift} min={-1} max={1} onChange={(exposureShift) => adjustStock({ exposureShift })} display={PERCENT} />
            <DevSlider label="Film gamma" value={settings.filmGamma} defaultValue={1} min={0.5} max={2} onChange={(filmGamma) => updateSettings({ filmGamma }, "Film Gamma")} />
          </div>
          <label className="flex items-center justify-between text-xs">Halation color
            <input type="color" value={stock.haloColor} onChange={(event) => adjustStock({ haloColor: event.target.value })} />
          </label>
          <Button variant="primary" onClick={saveStock}>Save stock</Button>
          <Button variant="ghost" onClick={() => updateSettings({ filmStock: null }, "Remove Custom Film Response")}>Remove custom response</Button>
        </>}
      </>}
      {status && <p role="status" className={note}>{status}</p>}
      <Button variant="ghost" icon={<IconBook2 size={15} />} onClick={() => openGuide(tool)}>Read the tutorial</Button>
    </section>
  );
}
