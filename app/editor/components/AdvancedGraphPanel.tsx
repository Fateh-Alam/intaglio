"use client";

import { useState } from "react";
import { IconArrowDown, IconArrowUp, IconChevronDown, IconTopologyRing2 } from "@tabler/icons-react";
import type { EditorSettings } from "../../types/editor";
import type { GradeGraph, GradeNode, GradeNodeKind } from "../../types/document";
import { Button, Switch } from "../../ui/Controls";
import { DevSlider } from "../../ui/DevSlider";
import { PERCENT } from "../../ui/sliderValues";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { compileGradeGraph, moveGradeNode } from "../render/compileGradeGraph";
import { GradeGraphWorkspace } from "./GradeGraphWorkspace";

const fixedStages = new Set<GradeNodeKind>(["source", "geometry", "display-transform", "output"]);

const stageNames: Partial<Record<GradeNodeKind, string>> = {
  develop: "Basic adjustments",
  curve: "Tone curve",
  "oklch-mixer": "Color mixer",
  "color-wheels": "Color wheels",
  lut: "Color look (LUT)",
  "plate-composite": "Masked adjustments",
  film: "Film emulation",
  optical: "Lens effects",
  sharpen: "Sharpening",
};

const stageDescriptions: Partial<Record<GradeNodeKind, string>> = {
  develop: "Exposure, white balance, and contrast for the whole photo.",
  curve: "Changes how bright or dark each tone appears.",
  "oklch-mixer": "Adjusts individual colors, such as greens or oranges.",
  "color-wheels": "Tints shadows, midtones, and highlights separately.",
  lut: "Applies the .cube file you loaded under Color looks.",
  "plate-composite": "Applies edits to the areas you selected in Masks.",
  film: "Applies the color and tonal response of the selected film stock.",
  halation: "Adds a warm fringe around bright edges.",
  bloom: "Spreads a soft glow around bright areas.",
  optical: "Applies effects such as vignette and grain.",
  sharpen: "Makes fine detail and edges more distinct.",
};

const adjustments = {
  develop: { key: "contrast", label: "Contrast", min: -1 },
  "oklch-mixer": { key: "hslOrangeSat", label: "Orange saturation", min: -1 },
  film: { key: "filmEmulationStrength", label: "Film strength", min: 0 },
  halation: { key: "halation", label: "Halation", min: 0 },
  bloom: { key: "bloom", label: "Bloom", min: 0 },
  optical: { key: "vignette", label: "Vignette", min: 0 },
  sharpen: { key: "sharpness", label: "Sharpness", min: 0 },
} satisfies Partial<Record<GradeNodeKind, { key: keyof EditorSettings; label: string; min: number }>>;

function stageName(node: GradeNode) {
  return stageNames[node.kind] ?? node.name;
}

export default function AdvancedGraphPanel({ graph, onGraphChange, settings, updateSetting }: {
  graph: GradeGraph;
  onGraphChange: (graph: GradeGraph) => void;
  settings: EditorSettings;
  updateSetting: <K extends keyof EditorSettings>(key: K, value: EditorSettings[K]) => void;
}) {
  const [showNodes, setShowNodes] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>("develop");
  let ordered: GradeNode[] = [];
  let error = "";
  try {
    ordered = compileGradeGraph(graph).filter((node) => node.id !== "__legacy-lut");
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }

  const steps = (error ? graph.nodes : ordered).filter((node) => !fixedStages.has(node.kind) && !node.kind.startsWith("mask-"));
  const selected = (showNodes ? graph.nodes : steps).find((node) => node.id === selectedId);
  const stepIndex = steps.findIndex((node) => node.id === selected?.id);

  function updateNode(nodeId: string, update: (node: GradeNode) => GradeNode) {
    onGraphChange({ ...graph, nodes: graph.nodes.map((node) => node.id === nodeId ? update(node) : node) });
  }

  function selectNode(id: string) {
    setSelectedId(id);
    // Fixed stages and mask side inputs only appear in the diagram.
    if (!steps.some((node) => node.id === id)) setShowNodes(true);
  }

  function renderControls(node: GradeNode) {
    if (fixedStages.has(node.kind)) return <p className="text-xs text-[var(--ui-text-2)]">This step has a fixed position in the edit.</p>;
    if (node.kind.startsWith("mask-")) return <p className="text-xs text-[var(--ui-text-2)]">Open Masks to edit this selection. It feeds the Masked adjustments step.</p>;

    const plates = settings.adjustmentLayers.filter((plate) => plate.maskIds.length > 0);
    const adjustment = adjustments[node.kind as keyof typeof adjustments];
    const setting = adjustment && { ...settings, ...node.params }[adjustment.key];

    return (
      <div role="group" aria-label={stageName(node)} className="space-y-1.5">
        {stageDescriptions[node.kind] && <p className="text-[11.5px] leading-relaxed text-[var(--ui-text-2)]">{stageDescriptions[node.kind]}</p>}
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-1 gap-y-0.5">
          <div className="flex items-center gap-1">
            <Button variant="ghost" className="px-1.5!" aria-label="Move earlier" icon={<IconArrowUp size={13} aria-hidden="true" />}
              disabled={Boolean(error) || stepIndex <= 0} onClick={() => onGraphChange(moveGradeNode(graph, node.id, -1))}>Earlier</Button>
            <Button variant="ghost" className="px-1.5!" aria-label="Move later" icon={<IconArrowDown size={13} aria-hidden="true" />}
              disabled={Boolean(error) || stepIndex < 0 || stepIndex >= steps.length - 1} onClick={() => onGraphChange(moveGradeNode(graph, node.id, 1))}>Later</Button>
          </div>
          <div className="min-w-20">
            <Switch label="Apply" checked={node.enabled} onChange={(enabled) => updateNode(node.id, (current) => ({ ...current, enabled }))} />
          </div>
        </div>
        <DevSlider label="Step strength" min={0} max={1} step={0.01} defaultValue={1} value={node.opacity}
          display={PERCENT} disabled={!node.enabled}
          onChange={(opacity) => updateNode(node.id, (current) => ({ ...current, opacity }))} />
        {!error && (
          <div className="space-y-1.5">
            {(stepIndex > 0 || node.mixWithPrevious) && (
              <label className="block text-xs text-[var(--ui-text-2)]">Input and mix
                <select aria-label="Grade mixer" className="ui-focus mt-1 w-full rounded-lg bg-[var(--ui-control)] p-2 text-[var(--ui-text)]"
                  value={node.mixWithPrevious ?? ""}
                  onChange={(e) => {
                    const mode = e.target.value;
                    updateNode(node.id, (current) => ({ ...current, mixWithPrevious: mode === "parallel" || mode === "layer" ? mode : undefined }));
                  }}>
                  <option value="">Serial · edit the previous result</option>
                  <option value="parallel" disabled={stepIndex === 0}>Parallel · add changes</option>
                  <option value="layer" disabled={stepIndex === 0}>Layer · blend over previous</option>
                </select>
              </label>
            )}
            {node.mixWithPrevious && <p className="text-[11.5px] leading-relaxed text-[var(--ui-text-2)]">
              {stepIndex === 0 ? "The first step has no previous result to mix with." :
                node.mixWithPrevious === "parallel"
                  ? "Both steps start with the same image. This step adds its changes to the previous result."
                  : "Both steps start with the same image. Step strength controls how much of this result covers the previous one."}
            </p>}
            <label className="block text-xs text-[var(--ui-text-2)]">Node mask
              <select aria-label="Node mask" className="ui-focus mt-1 w-full rounded-lg bg-[var(--ui-control)] p-2 text-[var(--ui-text)]"
                value={node.maskPlateId ?? ""}
                onChange={(e) => {
                  const maskPlateId = e.target.value || undefined;
                  updateNode(node.id, (current) => ({ ...current, maskPlateId }));
                }}>
                <option value="">Whole photo</option>
                {node.maskPlateId && !plates.some((plate) => plate.id === node.maskPlateId) &&
                  <option value={node.maskPlateId} disabled>Missing mask · bypassed</option>}
                {plates.map((plate) => <option key={plate.id} value={plate.id}>{plate.name}</option>)}
              </select>
            </label>
          </div>
        )}
        {adjustment && typeof setting === "number" && (
          <DevSlider label={adjustment.label} min={adjustment.min} max={1} step={0.01} defaultValue={DEFAULT_SETTINGS[adjustment.key]} value={setting} disabled={!node.enabled}
            onChange={(value) => {
              if (adjustment.key in node.params) {
                updateNode(node.id, (current) => ({ ...current, params: { ...current.params, [adjustment.key]: value } } as GradeNode));
              } else {
                updateSetting(adjustment.key, value);
              }
            }} />
        )}
      </div>
    );
  }

  return (
    <section className="sg-grade-order space-y-2 md:space-y-3" aria-label="Edit order">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-[var(--ui-text)]">{showNodes ? "Node graph" : "How your edits are applied"}</h3>
          <Button variant="ghost" className="shrink-0 px-2" onClick={() => setShowNodes(!showNodes)}
            icon={showNodes ? undefined : <IconTopologyRing2 size={14} aria-hidden="true" />}>
            {showNodes ? "Back to list" : "View nodes"}
          </Button>
        </div>
        <p className="mt-0.5 text-[12px] leading-snug text-[var(--ui-text-2)] md:leading-relaxed">
          {showNodes ? "Drag nodes to arrange the diagram. Use Earlier or Later to change the order of the edits." : "Edits run from top to bottom. Turn a step off to compare, or move it to change what runs first."}
        </p>
      </div>
      {error && <p role="alert" className="text-xs text-[var(--ui-danger)]">{error}</p>}
      <label className="flex items-center justify-between gap-2 text-xs text-[var(--ui-text-2)]">
        {showNodes ? "Selected node" : "Jump to step"}
        <select aria-label="Selected grade node" value={selected?.id ?? ""} onChange={(event) => selectNode(event.target.value)}
          className="ui-focus h-8 min-w-0 w-[58%] rounded-lg bg-[var(--ui-control)] px-2 text-xs text-[var(--ui-text)] ring-1 ring-inset ring-[var(--ui-line)]">
          {graph.nodes.map((node) => <option key={node.id} value={node.id}>{stageName(node)}{node.enabled ? "" : " · Off"}</option>)}
          <option value="" disabled>Choose a step</option>
        </select>
      </label>
      {showNodes ? (
        <>
          <GradeGraphWorkspace graph={graph} selectedNodeId={selectedId} onSelectNode={setSelectedId} getNodeLabel={stageName}
            onMoveNode={(id, position) => updateNode(id, (node) => ({ ...node, position }))} />
          {selected && renderControls(selected)}
        </>
      ) : (
        <ol aria-label="Edit steps" className="divide-y divide-[var(--ui-line)] rounded-[8px] border border-[var(--ui-line)]">
          {steps.map((node) => {
            const active = node.id === selected?.id;
            return (
              <li key={node.id} data-bypassed={!node.enabled || undefined} className={active ? "bg-[var(--ui-surface)]" : undefined}>
                <button type="button" aria-expanded={active} onClick={() => setSelectedId(active ? null : node.id)}
                  className="ui-focus flex min-h-9 w-full items-center gap-2 px-2.5 text-left text-[12px] hover:bg-white/[0.04]">
                  <IconChevronDown size={14} aria-hidden="true" className={`shrink-0 text-[var(--ui-text-2)] ${active ? "" : "-rotate-90"}`} />
                  <span className="min-w-0 flex-1 font-medium text-[var(--ui-text)]">{stageName(node)}
                    {node.mixWithPrevious && <span className="text-[11px] text-[var(--ui-text-2)]"> · {node.mixWithPrevious === "parallel" ? "Parallel" : "Layer"}</span>}
                    {node.maskPlateId && <span className="text-[11px] text-[var(--ui-text-2)]"> · Masked</span>}
                  </span>
                  <span className="ui-num shrink-0 text-[11px] text-[var(--ui-text-2)]">{node.enabled ? `${Math.round(node.opacity * 100)}%` : "Off"}</span>
                </button>
                {active && <div className="px-3 pb-2.5">{renderControls(node)}</div>}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
