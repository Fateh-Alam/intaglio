"use client";

import { FeedbackContext } from "../../ui/Interface";
import { PERCENT } from "../../ui/sliderValues";
import { useContext, useState } from "react";
import { IconDownload, IconFileImport, IconPlus } from "@tabler/icons-react";
import { saveFile } from "../../lib/platform";
import { Button, Segmented } from "../../ui/Controls";
import { DevSlider } from "../../ui/DevSlider";
import { useEditorState } from "../hooks/useEditorState";
import { bakeGradeLut } from "../render/bakeGradeLut";
import AdvancedGraphPanel from "./AdvancedGraphPanel";
import { GradingScopes } from "./GradingScopes";

const tabs = [
  { id: "graph", label: "Edit order" },
  { id: "scopes", label: "Scopes" },
  { id: "lut", label: "Color looks" },
] as const;

export function ProGradingPanel() {
  const editor = useEditorState();
  const personality = useContext(FeedbackContext);
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("graph");
  const [size, setSize] = useState<33 | 65>(33);
  const [baking, setBaking] = useState(false);
  const [message, setMessage] = useState("");

  const exportGrade = async () => {
    setBaking(true);
    setMessage("");
    await new Promise((resolve) => setTimeout(resolve, 30));
    try {
      const cube = bakeGradeLut(editor.settings, editor.gradeGraph, size);
      const saved = await saveFile(new Blob([cube], { type: "text/plain" }), `silvergrain-color-grade-${size}.cube`);
      if (saved) setMessage("Color look exported.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBaking(false);
    }
  };

  return (
    <div className="sg-grade flex h-full flex-col">
      <h2 className={personality ? "sg-task-title" : "sr-only"}>Pro grading</h2>
      <div className="px-3 pt-3">
        <Segmented appearance="tabs" label="Grading tools" value={tab} onChange={setTab} options={tabs} />
      </div>
      <div key={tab} className="ui-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {tab === "graph" && <AdvancedGraphPanel graph={editor.gradeGraph} onGraphChange={editor.setGradeGraph} settings={editor.settings} updateSetting={editor.updateSetting} />}
        {tab === "scopes" && <GradingScopes sample={editor.histogram?.scopeSample} />}
        {tab === "lut" && (
          <section className="space-y-4" aria-label="Color looks">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--ui-text)]">Apply a color look</h3>
              <p className="mb-3 mt-1 text-xs leading-relaxed text-[var(--ui-text-2)]">A LUT applies the same color changes to any photo. Import a .cube file or create your own look.</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] bg-[var(--ui-control)] text-[12px] font-medium text-[var(--ui-text)] ring-1 ring-inset ring-[var(--ui-line)] transition-colors hover:bg-white/[0.06] focus-within:ring-[var(--ui-accent)]">
                  <IconFileImport size={14} stroke={1.8} aria-hidden="true" /> Import .cube
                  <input type="file" accept=".cube" onChange={editor.handleLutUpload} className="sr-only" />
                </label>
                <Button icon={<IconPlus size={14} stroke={1.8} aria-hidden="true" />} onClick={() => editor.setIsLUTCreatorOpen(true)}>Create LUT</Button>
              </div>
              {editor.settings.lutTexture && (
                <div className="mt-3">
                  <DevSlider label="Look strength" value={editor.settings.lutStrength} defaultValue={1} min={0} max={1} onChange={(value) => editor.updateSetting("lutStrength", value)} display={PERCENT} />
                </div>
              )}
            </div>
            <div className="border-t border-[var(--ui-line)] pt-4">
              <h3 className="text-[13px] font-semibold text-[var(--ui-text)]">Save this photo’s color look</h3>
              <p className="mb-3 mt-1 text-xs leading-relaxed text-[var(--ui-text-2)]">Reuse the overall color, contrast, and film tones on another photo. Masks, cropping, grain, and other image effects stay with this photo.</p>
              <Button variant="primary" className="w-full" disabled={baking} onClick={exportGrade} icon={<IconDownload size={14} stroke={2} aria-hidden="true" />}>
                {baking ? "Exporting…" : "Export look as .cube"}
              </Button>
              {message && <p role="status" className="mt-2 text-xs text-[var(--ui-text-2)]">{message}</p>}
              <details className="mt-3 text-xs text-[var(--ui-text-2)]">
                <summary className="ui-focus cursor-pointer py-1.5">Export options</summary>
                <label className="flex min-h-8 items-center justify-between gap-2">LUT resolution
                  <select value={size} onChange={(event) => setSize(event.target.value === "65" ? 65 : 33)} className="ui-focus h-8 rounded-[7px] bg-[var(--ui-control)] px-2 text-xs ring-1 ring-inset ring-[var(--ui-line)]">
                    <option value={33}>Standard (33³)</option>
                    <option value={65}>Fine (65³)</option>
                  </select>
                </label>
                <p className="mt-1">The .cube uses sRGB for input and output. It combines basic color adjustments, tone curves, wheels, the mixer, LUT and film in edit order. Effects that depend on nearby pixels, such as sharpening and bloom, stay out of the file.</p>
              </details>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
