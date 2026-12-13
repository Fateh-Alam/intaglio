"use client";

import { IconCheck } from "@tabler/icons-react";
import { useEditorState } from "../editor/hooks/useEditorState";
import { isPerformanceMode, PERFORMANCE_MODES } from "../editor/pageTypes";
import { SURROUND_COLORS, type Surround, useShell } from "../editor/shell/useShell";

const surrounds: Record<Surround, string> = {
  black: "Black",
  dark: "Dark grey",
  medium: "Medium grey",
};

export default function WorkspacePreferences() {
  const shell = useShell();
  const { performanceMode, setPerformanceMode } = useEditorState();
  const histogram = !shell.histogramVisible ? "hidden" : shell.histogramDetached ? "floating" : "docked";

  return <>
    <section className="sg-pref-group">
      <h4>Canvas</h4>
      <label className="sg-pref-row">
        <span>Preview quality<small>Draft uses less GPU power. Export quality stays the same.</small></span>
        <select aria-label="Preview quality" value={performanceMode} onChange={event => {
          const mode = event.currentTarget.value;
          if (isPerformanceMode(mode)) setPerformanceMode(mode);
        }}>
          {PERFORMANCE_MODES.map(mode => <option key={mode.id} value={mode.id}>{mode.label}</option>)}
        </select>
      </label>
      <div className="sg-pref-row">
        <span>Photo surround<small>{surrounds[shell.surround]} behind the photo.</small></span>
        <div role="group" className="sg-pref-swatches" aria-label="Photo surround">
          {(Object.keys(surrounds) as Surround[]).map(id =>
            <button type="button" key={id} className="ui-focus"
              title={surrounds[id]} aria-label={surrounds[id]} aria-pressed={shell.surround === id}
              style={{ backgroundColor: SURROUND_COLORS[id] }} onClick={() => shell.setSurround(id)}>
              {shell.surround === id && <IconCheck size={16} color="white" stroke={2.5} aria-hidden />}
            </button>
          )}
        </div>
      </div>
      <label className="sg-pref-row">
        <span>Histogram<small>See how light and dark tones are distributed.</small></span>
        <select aria-label="Histogram" value={histogram} onChange={event => {
          const next = event.currentTarget.value;
          // Hiding keeps the previous docking choice for the editor's H shortcut.
          if (next !== "hidden") shell.setHistogramDetached(next === "floating");
          shell.setHistogramVisible(next !== "hidden");
        }}>
          <option value="docked">Docked in Edit</option>
          <option value="floating">Floating</option>
          <option value="hidden">Hidden</option>
        </select>
      </label>
      {histogram === "floating" && <div className="sg-pref-row">
        <span>Floating histogram<small>Return it to its original corner.</small></span>
        <button type="button" className="sg-pref-action ui-focus" disabled={!shell.histogramPosition}
          onClick={() => shell.setHistogramPosition(null)}>Reset position</button>
      </div>}
    </section>

    <section className="sg-pref-group">
      <h4>Viewing aids for this session</h4>
      <label className="sg-pref-row">
        <span>Clipping warnings<small>Flag lost detail in shadows and highlights. Press J to toggle.</small></span>
        <input type="checkbox" role="switch" aria-label="Clipping warnings" checked={shell.showClipping}
          onChange={event => shell.setShowClipping(event.currentTarget.checked)} />
      </label>
      <label className="sg-pref-row">
        <span>Focus peaking<small>Highlight sharp edges to check focus. Press P to toggle.</small></span>
        <input type="checkbox" role="switch" aria-label="Focus peaking" checked={shell.focusPeaking}
          onChange={event => shell.setFocusPeaking(event.currentTarget.checked)} />
      </label>
      <label className="sg-pref-row">
        <span>Safe areas<small>Show title and action guides while placing text.</small></span>
        <input type="checkbox" role="switch" aria-label="Safe areas" checked={shell.showSafeGuides}
          onChange={event => shell.setShowSafeGuides(event.currentTarget.checked)} />
      </label>
    </section>
  </>;
}
