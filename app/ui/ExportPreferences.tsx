"use client";

import { useState } from "react";
import { useEditorState } from "../editor/hooks/useEditorState";
import {
  clearExportDefaults, exportScales, loadExportDefaults, saveExportDefaults, standardExport, supportsPngProfiles, type ExportDefaults,
} from "./exportDefaults";

export default function ExportPreferences() {
  const { imageSrc, applyExportDefaults } = useEditorState();
  const [defaults, setDefaults] = useState(loadExportDefaults);
  const value = defaults ?? standardExport;
  const [error, setError] = useState(false);

  function change(patch: Partial<ExportDefaults>) {
    const next = { ...value, ...patch };
    const saved = saveExportDefaults(next);
    setError(!saved);
    if (!saved) return;
    setDefaults(next);
    // The one-click Firebird action starts from the empty editor's export state.
    if (!imageSrc) applyExportDefaults(next);
  }

  function usePrevious() {
    const cleared = clearExportDefaults();
    setError(!cleared);
    if (!cleared) return;
    setDefaults(null);
    if (!imageSrc) applyExportDefaults(standardExport);
  }

  return <section className="sg-pref-group">
    <h4>Still photos</h4>
    <label className="sg-pref-row">
      <span>File format<small>Applies to new photos. Open edits and saved projects keep their export settings.</small></span>
      <select aria-label="Default file format" value={value.format}
        onChange={e => change({ format: e.currentTarget.value as ExportDefaults["format"], profile: "srgb" })}>
        <option value="image/jpeg">JPEG</option>
        <option value="image/png">PNG</option>
        <option value="image/webp">WebP</option>
      </select>
    </label>
    <label className="sg-pref-row">
      <span>Image size<small>{value.scale >= 2 ? "Enlarging the crop uses more memory." : "1× keeps the cropped pixel dimensions."}</small></span>
      <select aria-label="Default export scale" value={value.scale} onChange={e => change({ scale: Number(e.currentTarget.value) })}>
        {exportScales.map(scale => <option key={scale} value={scale}>{scale}×</option>)}
      </select>
    </label>
    {value.format === "image/png" ? supportsPngProfiles() && <label className="sg-pref-row">
      <span>PNG colour and range<small>{value.profile === "pq"
        ? "For HDR displays. Choose sRGB for everyday sharing."
        : "PNG saves a lossless image. Wider colour requires a compatible viewer."}</small></span>
      <select aria-label="Default PNG colour and range" value={value.profile}
        onChange={e => change({ profile: e.currentTarget.value as ExportDefaults["profile"] })}>
        <option value="srgb">sRGB · 8 bit</option>
        <option value="p3">Display P3 · 16 bit</option>
        <option value="pq">HDR · Rec. 2020 PQ · 16 bit</option>
      </select>
    </label> : <label className="sg-pref-row">
      <span>Quality · {value.quality}%<small>Higher quality keeps more detail and makes larger files.</small></span>
      <input type="range" aria-label="Default export quality" min={10} max={100} step={1}
        aria-valuetext={value.quality + "%"} value={value.quality} onChange={e => change({ quality: e.currentTarget.valueAsNumber })} />
    </label>}
    <div className="sg-pref-row">
      <span>New photos<small>{defaults
        ? "Each photo starts with the defaults above."
        : "Each photo picks up the previous export settings in this session. Set a default by changing an option above."}</small></span>
      <button type="button" className="sg-pref-action ui-focus" onClick={defaults ? usePrevious : () => change(standardExport)}>
        {defaults ? "Use last settings" : "Use these defaults"}
      </button>
    </div>
    {error && <p role="alert">Silvergrain couldn’t save these export defaults. Try again.</p>}
  </section>;
}
