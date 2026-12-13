"use client";
import { EV } from "../../ui/sliderValues";
import { useState } from "react";
import { useEditorState } from "../hooks/useEditorState";
import { DevSlider } from "../../ui/DevSlider";
import { Button, Switch } from "../../ui/Controls";
import type { RawDevelopState } from "../../types/document";

export function RawControls() {
  const { rawDevelop, rawProgress, redevelopRaw, cancelRawDecode } = useEditorState();
  const [draft, setDraft] = useState(rawDevelop);
  const update = (p: Partial<RawDevelopState>) => setDraft((s) => ({ ...s, ...p }));
  if (!rawDevelop.enabled) return null;
  return (
    <details className="border-b border-[var(--ui-line)] px-3 py-2 text-xs">
      <summary className="cursor-pointer font-medium">
        RAW development · {rawDevelop.decoder?.name === "apple-raw" ? "Apple RAW" : "LibRaw"}
      </summary>
      <div className="mt-3 space-y-2">
        <Switch
          label="As-shot white balance"
          checked={draft.whiteBalance !== "custom"}
          onChange={(on) => update({ whiteBalance: on ? "as-shot" : "custom" })}
        />
        {draft.whiteBalance === "custom" && (
          <>
            <DevSlider
              label="Temperature"
              min={2000}
              max={20000}
              step={50}
              value={draft.temperature}
              display={{ suffix: " K", digits: 0 }}
              defaultValue={6500}
              onChange={(temperature) => update({ temperature })}
            />
            <DevSlider
              label="Tint"
              min={-150}
              max={150}
              step={1}
              value={draft.tint}
              onChange={(tint) => update({ tint })}
            />
          </>
        )}
        <DevSlider
          label="Sensor exposure"
          min={-2}
          max={3}
          step={0.05}
          display={{ ...EV, suffix: " EV", signed: false }}
          value={draft.exposureCompensation}
          onChange={(exposureCompensation) => update({ exposureCompensation })}
        />
        <label className="flex items-center justify-between">
          Highlights
          <select
            className="rounded-lg bg-[var(--ui-control)] p-2"
            value={draft.highlightMode}
            onChange={(e) => update({ highlightMode: e.target.value as RawDevelopState["highlightMode"] })}
          >
            <option value="clip">Clip</option>
            <option value="blend">Camera default</option>
            <option value="reconstruct">Recover</option>
          </select>
        </label>
        <p className="leading-relaxed text-[var(--ui-text-2)]">
          Develop again from the camera file. Your edits stay in place. Save the project to keep this development.
        </p>
        {rawProgress ? (
          <Button variant="secondary" onClick={cancelRawDecode}>
            Cancel development
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => void redevelopRaw(draft)}>Develop RAW</Button>
            <Button variant="secondary" onClick={() => setDraft(rawDevelop)}>
              Revert
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}
