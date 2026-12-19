import { isDesktopApp } from "../../lib/platform";
import React, { useEffect } from "react";
import { IconChevronDown, IconDownload, IconPhoto, IconX } from "@tabler/icons-react";
import { useEditorState } from "../hooks/useEditorState";
import { EXPORT_RECIPES } from "../pageTypes";
import type { ExportRecipe } from "../pageTypes";
import { ExportMatchIndicator } from "./ExportMatchIndicator";

import { FeedbackContext } from "../../ui/Interface";
import { hasVisibleOverlays } from "../render/overlayCompositor";
import { ExportInspection } from "./ExportInspection";
import { cropSize } from "../../lib/cropGeometry";
import { TaskThumbnail, TaskThumbnails } from "../shell/TaskThumbnail";
import "./delivery.css";

const formatNames = { "image/jpeg": "JPG", "image/png": "PNG", "image/webp": "WebP" };

export function ExportModal() {
  const { isExportModalOpen } = useEditorState();
  return isExportModalOpen ? <ExportSettings /> : null;
}

function ExportSettings() {
  const [inspecting, setInspecting] = React.useState(false);
  const personality = React.useContext(FeedbackContext);
  const {
    imageInfo, imageName, settings, watermark, textOverlay,
    setIsExportModalOpen,
    exportFormat,
    exportProfile, setExportProfile,
    setExportFormat,
    exportQuality,
    setExportQuality,
    exportScale,
    setExportScale,
    activeExportRecipeId,
    setActiveExportRecipeId,
    exportSafetyWarnings,
    handleExport,
    handleCarouselExport,
  } = useEditorState();

  const [busy, setBusy] = React.useState(false);
  const lock = React.useRef(false);
  async function prepare(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try { await action(); }
    finally { lock.current = false; setBusy(false); }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || lock.current) return;
      if (inspecting) setInspecting(false);
      else setIsExportModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inspecting, setIsExportModalOpen]);

  const applyExportRecipe = (recipe: ExportRecipe) => {
    setActiveExportRecipeId(recipe.id);
    setExportFormat(recipe.format);
    setExportQuality(recipe.quality);
    setExportScale(recipe.scale);
  };

  if (inspecting) return <ExportInspection back={() => setInspecting(false)} />;

  if (personality) {
    const size = imageInfo && cropSize(imageInfo.width, imageInfo.height, settings.crop, exportScale);
    const overlays = hasVisibleOverlays({ text: textOverlay, watermark });
    const close = () => setIsExportModalOpen(false);
    return (
      <div className="fixed inset-0 z-[100] grid place-items-center bg-black/65 p-3 backdrop-blur-md" onClick={close}>
        <div className="sg-delivery" role="dialog" aria-modal="true" aria-labelledby="export-modal-title" onClick={e => e.stopPropagation()}>
          <header>
            <h3 id="export-modal-title"><span className="sg-mode-mark" />Export Image</h3>
            <button type="button" aria-label="Close export modal" onClick={close}><IconX size={18} /></button>
          </header>
          <div className="delivery-body">
            <figure>
              <TaskThumbnails>
                <TaskThumbnail settings={settings} fallback={<IconPhoto size={36} />} />
              </TaskThumbnails>
              <figcaption>
                <strong>{imageName}</strong>
                <span>{formatNames[exportFormat]}{size && ` · ${size.width} × ${size.height} px`}</span>
                {overlays && <small>Use Preview export to check overlays.</small>}
              </figcaption>
            </figure>
            <div className="delivery-settings">
              <label htmlFor="delivery-recipe">Export preset</label>
              <div className="delivery-select">
                <select id="delivery-recipe" value={activeExportRecipeId ?? ""} onChange={e => {
                  const recipe = EXPORT_RECIPES.find(item => item.id === e.target.value);
                  if (recipe) applyExportRecipe(recipe);
                  else setActiveExportRecipeId(null);
                }}>
                  <option value="">Custom</option>
                  {EXPORT_RECIPES.map(recipe => <option key={recipe.id} value={recipe.id}>
                    {recipe.name} · {formatNames[recipe.format]} · {recipe.scale}×
                  </option>)}
                </select>
                <IconChevronDown size={16} />
              </div>
              {activeExportRecipeId?.startsWith("ig-") && <small>This preset keeps your current crop.</small>}
              <fieldset>
                <legend>Format</legend>
                <div className="delivery-strip">
                  {(["image/jpeg", "image/png", "image/webp"] as const).map(format =>
                    <button type="button" key={format} aria-pressed={format === exportFormat}
                      onClick={() => { setActiveExportRecipeId(null); setExportFormat(format); }}>
                      {formatNames[format]}
                    </button>)}
                </div>
              </fieldset>
              <fieldset>
                <legend>Scale</legend>
                <div className="delivery-strip">
                  {[0.5, 1, 2, 4].map(scale =>
                    <button type="button" key={scale} aria-pressed={scale === exportScale}
                      onClick={() => { setActiveExportRecipeId(null); setExportScale(scale); }}>
                      {scale}×
                    </button>)}
                </div>
              </fieldset>
              {exportFormat === "image/png" && isDesktopApp() && navigator.platform.startsWith("Mac") && <>
                <label htmlFor="delivery-profile">PNG colour and range</label>
                <div className="delivery-select">
                  <select id="delivery-profile" value={exportProfile} onChange={e => setExportProfile(e.currentTarget.value as typeof exportProfile)}>
                    <option value="srgb">sRGB · 8 bit</option>
                    <option value="p3">Display P3 · 16 bit</option>
                    <option value="pq">HDR · Rec. 2020 PQ · 16 bit</option>
                  </select>
                  <IconChevronDown size={16} />
                </div>
              </>}
              {exportFormat === "image/png" ? <p>Quality <strong>Lossless</strong></p> : <>
                <label htmlFor="export-quality-range">Quality <strong>{exportQuality}%</strong></label>
                <input id="export-quality-range" type="range" min="10" max="100" value={exportQuality}
                  style={{ "--quality": ((exportQuality - 10) / 90 * 100) + "%" } as React.CSSProperties}
                  onChange={e => { setActiveExportRecipeId(null); setExportQuality(Number(e.target.value)); }} />
              </>}
            </div>
            <div className="delivery-checks">
              <ExportMatchIndicator disabled={busy} inspect={() => setInspecting(true)} />
              {!!exportSafetyWarnings.length && <details>
                <summary>{exportSafetyWarnings.length} export {exportSafetyWarnings.length === 1 ? "note" : "notes"}</summary>
                {exportSafetyWarnings.map(warning => <p key={warning.title}>
                  <b data-tone={warning.tone}>{warning.title}</b> {warning.detail}
                </p>)}
              </details>}
            </div>
          </div>
          <footer>
            <button type="button" disabled={busy} className="delivery-copy" onClick={() => void prepare(() => handleExport(2048))}>Save a 2048 px copy</button>
            <button type="button" disabled={busy} aria-label="Export Carousel (3-slide ZIP)" onClick={() => void prepare(handleCarouselExport)}>{exportFormat === "image/png" && exportProfile !== "srgb" ? "sRGB carousel · 3-slide ZIP" : "Carousel · 3-slide ZIP"}</button>
            <button type="button" disabled={busy} onClick={() => void prepare(() => handleExport())}>
              <IconDownload size={17} />{busy ? "Preparing…" : "Export Single"}
            </button>
          </footer>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={() => setIsExportModalOpen(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className="ui-root relative flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[18px] bg-[var(--ui-panel)] ring-1 ring-inset ring-[var(--ui-line-strong)] shadow-[var(--ui-shadow-pop)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--ui-line)] px-6 py-5">
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ui-accent-strong)]">
              <IconDownload size={14} stroke={1.8} />
              Delivery
            </div>
            <h3 id="export-modal-title" className="mt-1 text-[18px] font-semibold tracking-[-0.015em] text-[var(--ui-text)]">
              Export Image
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close export modal"
            onClick={() => setIsExportModalOpen(false)}
            className="ui-focus grid h-8 w-8 place-items-center rounded-[8px] text-[var(--ui-text-2)] transition-colors hover:bg-white/[0.06] hover:text-[var(--ui-text)]"
          >
            <IconX size={16} />
          </button>
        </div>

        <div className="ui-scroll space-y-5 overflow-y-auto px-6 py-5">
          {/* Recipes */}
          <div className="space-y-2.5">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">
              Export presets
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {EXPORT_RECIPES.map((recipe) => {
                const active = activeExportRecipeId === recipe.id;
                return (
                  <button
                    type="button"
                    key={recipe.id}
                    aria-pressed={active}
                    onClick={() => applyExportRecipe(recipe)}
                    className={`ui-focus rounded-[12px] p-3 text-left ring-1 ring-inset transition-colors ${
                      active
                        ? "bg-[var(--ui-accent-soft)] ring-[var(--ui-accent)]/50"
                        : "bg-white/[0.025] ring-[var(--ui-line)] hover:bg-white/[0.05]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[12.5px] font-semibold text-[var(--ui-text)]">
                        {recipe.name}
                      </span>
                      <span
                        className={`ui-num shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                          active
                            ? "bg-[var(--ui-accent)]/20 text-[var(--ui-accent-strong)]"
                            : "bg-white/[0.06] text-[var(--ui-text-2)]"
                        }`}
                      >
                        {recipe.format.split("/")[1].toUpperCase().replace("JPEG", "JPG")} · {recipe.scale}x
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--ui-text-2)]">
                      {recipe.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Format */}
          <div className="space-y-2">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">
              Format
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["image/jpeg", "image/png", "image/webp"] as const).map((fmt) => {
                const active = exportFormat === fmt;
                return (
                  <button
                    type="button"
                    key={fmt}
                    aria-pressed={active}
                    onClick={() => {
                      setActiveExportRecipeId(null);
                      setExportFormat(fmt);
                    }}
                    className={`ui-focus h-9 rounded-[10px] text-[12.5px] font-semibold ring-1 ring-inset transition-colors ${
                      active
                        ? "bg-[var(--ui-accent)] text-[var(--ui-accent-ink)] ring-transparent"
                        : "bg-[var(--ui-control)] text-[var(--ui-text-2)] ring-[var(--ui-line)] hover:bg-[var(--ui-control-hover)] hover:text-[var(--ui-text)]"
                    }`}
                  >
                    {fmt.split("/")[1].toUpperCase().replace("JPEG", "JPG")}
                  </button>
                );
              })}
            </div>
          </div>

          {exportFormat === "image/png" && isDesktopApp() && navigator.platform.startsWith("Mac") && (
            <label className="block space-y-2 text-[12px]">PNG colour and range
              <select aria-label="PNG colour and range" className="block w-full rounded-lg bg-[var(--ui-control)] p-2"
                value={exportProfile} onChange={e => setExportProfile(e.currentTarget.value as typeof exportProfile)}>
                <option value="srgb">sRGB · 8 bit</option>
                <option value="p3">Display P3 · 16 bit</option>
                <option value="pq">HDR · Rec. 2020 PQ · 16 bit</option>
              </select>
              <span className="block text-[var(--ui-text-3)]">{exportProfile === "pq"
                ? "203 nit reference white. Use an HDR viewer that reads PNG cICP. Display effects limit highlights to SDR."
                : exportProfile === "p3" ? "Includes a Display P3 profile. Colour managed viewers can show more saturated edits."
                : "Standard colour for sharing."}</span>
            </label>
          )}
          {exportFormat !== "image/png" && <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="export-quality-range" className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">
                Quality
              </label>
              <span className="ui-num text-[12px] font-medium text-[var(--ui-accent-strong)]">
                {exportQuality}%
              </span>
            </div>
            <input
              id="export-quality-range"
              type="range"
              min="10"
              max="100"
              value={exportQuality}
              onChange={(e) => {
                setActiveExportRecipeId(null);
                setExportQuality(Number(e.target.value));
              }}
              className="w-full accent-[var(--ui-accent)]"
            />
          </div>}

          {/* Scale */}
          <div className="space-y-2">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">
              Scale factor
            </span>
            <div className="grid grid-cols-4 gap-2">
              {[0.5, 1, 2, 4].map((scale) => {
                const active = exportScale === scale;
                return (
                  <button
                    type="button"
                    key={scale}
                    aria-pressed={active}
                    onClick={() => {
                      setActiveExportRecipeId(null);
                      setExportScale(scale);
                    }}
                    className={`ui-focus ui-num h-8 rounded-[8px] text-[12px] font-medium ring-1 ring-inset transition-colors ${
                      active
                        ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-strong)] ring-[var(--ui-accent)]/50"
                        : "bg-[var(--ui-control)] text-[var(--ui-text-2)] ring-[var(--ui-line)] hover:bg-[var(--ui-control-hover)] hover:text-[var(--ui-text)]"
                    }`}
                  >
                    {scale}x
                  </button>
                );
              })}
            </div>
          </div>

          {/* Parity & Safety */}
          <ExportMatchIndicator disabled={busy} inspect={() => setInspecting(true)} />

          {exportSafetyWarnings.length > 0 && (
            <div className="space-y-2">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ui-text-3)]">
                Export safety
              </span>
              <div className="space-y-2">
                {exportSafetyWarnings.map((warning) => (
                  <div
                    key={`${warning.title}-${warning.detail}`}
                    className={`rounded-[10px] p-3 ring-1 ring-inset ${
                      warning.tone === "warn"
                        ? "bg-[var(--ui-warn)]/10 ring-[var(--ui-warn)]/25"
                        : "bg-[var(--ui-accent-soft)] ring-[var(--ui-accent)]/25"
                    }`}
                  >
                    <div
                      className={`text-[12px] font-semibold ${
                        warning.tone === "warn" ? "text-[var(--ui-warn)]" : "text-[var(--ui-accent-strong)]"
                      }`}
                    >
                      {warning.title}
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--ui-text-2)]">
                      {warning.detail}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-[var(--ui-line)] bg-[var(--ui-chrome)]/60 px-6 py-4">
          <button type="button" disabled={busy} className="ui-focus w-full rounded-md px-2 py-1 text-sm sm:hidden [@media(pointer:coarse)]:block"
            onClick={() => void prepare(() => handleExport(2048))}>Save a 2048 px copy</button>
          <button
            type="button"
            onClick={() => setIsExportModalOpen(false)}
            className="ui-focus h-10 flex-1 rounded-[10px] bg-[var(--ui-control)] px-4 text-[12.5px] font-medium text-[var(--ui-text-2)] ring-1 ring-inset ring-[var(--ui-line)] transition-colors hover:bg-[var(--ui-control-hover)] hover:text-[var(--ui-text)]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void prepare(() => handleExport())}
            className="ui-focus h-10 flex-1 rounded-[10px] bg-[var(--ui-accent)] px-4 text-[12.5px] font-semibold text-[var(--ui-accent-ink)] shadow-[0_1px_0_rgba(255,255,255,0.15)_inset] transition-colors hover:bg-[var(--ui-accent-strong)]"
          >
            {busy ? "Preparing…" : "Export Single"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void prepare(handleCarouselExport)}
            className="ui-focus h-10 flex-[1.6] rounded-[10px] bg-white px-4 text-[12.5px] font-semibold text-[#0c0c0d] transition-colors hover:bg-[#ececee]"
          >
            {exportFormat === "image/png" && exportProfile !== "srgb" ? "Export sRGB Carousel" : "Export Carousel (3-slide ZIP)"}
          </button>
        </div>
      </div>
    </div>
  );
}
