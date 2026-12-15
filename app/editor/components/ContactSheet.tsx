"use client";

import { useEffect, useMemo, useState } from "react";
import { IconCheck, IconLayoutGrid } from "@tabler/icons-react";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import { PRESETS } from "../../lib/presets";
import { applyRecipe } from "../../lib/recipeEngine";
import type { EditorSettings } from "../../types/editor";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "../shell/useShell";
import { useFilmVault } from "../shell/FilmVault";
import { proofIssue, renderProofs } from "./proofRenderer";
import { ReferenceDialog } from "./ReferenceDialog";
import "./contact-sheet.css";

const films = FILM_EMULATIONS.filter(f => f.id !== "none").map(film => ({
  id: "film:" + film.id, name: film.name, kind: "Film",
  develop: (settings: EditorSettings) => ({ ...settings, filmEmulation: film.id, filmEmulationStrength: 1 }),
}));
const recipes = PRESETS.map(recipe => ({
  id: "recipe:" + recipe.id, name: recipe.name, kind: "Recipe",
  develop: (settings: EditorSettings) => applyRecipe(settings, recipe, recipe.intensityDefault ?? 1),
}));
const looks = [...films, ...recipes];
const starters = ["film:kodak_portra_400", "film:cinestill_800t", "film:kodak_tri_x_400",
  "recipe:cinematic-teal-orange", "recipe:bleach-bypass"];
const number = (index: number) => String(index).padStart(2, "0");

export function ContactSheet() {
  const { saved } = useFilmVault();
  const { cropDraft, setContactSheetOpen } = useShell();
  const { imageSrc, rawSource, rawDevelop, rawProgress, settings, gradeGraph, textOverlay, watermark, commitSettings } = useEditorState();
  const [lineup, setLineup] = useState(() => Array.from(new Set([...saved, ...starters, ...looks.map(l => l.id)]))
    .filter(id => id !== "film:" + settings.filmEmulation || settings.filmEmulationStrength !== 1).slice(0, 5));
  const request = useMemo(() => {
    const source = { imageSrc, rawSource, rawDevelop, rawProgress, settings, gradeGraph, textOverlay, watermark };
    const filmEnabled = gradeGraph.nodes.some(n => n.kind === "film" && n.enabled && n.opacity > 0 &&
      !Object.hasOwn(n.params, "filmEmulation") && !Object.hasOwn(n.params, "filmEmulationStrength"));
    const issue = cropDraft ? "Finish or cancel the crop before comparing looks." :
      proofIssue(source, "looks") ?? (!filmEnabled ? "Enable a Film layer without a stock override in Grade to compare looks." : null);
    const current = { id: "", name: "Current edit", kind: "Original", current: true, settings };
    const candidates = [current, ...lineup.map(id => {
      const look = looks.find(item => item.id === id)!;
      return { ...look, current: false, settings: look.develop(settings) };
    })];
    return { source, key: "looks" as const, candidates, issue };
  }, [imageSrc, rawSource, rawDevelop, rawProgress, settings, gradeGraph, textOverlay, watermark, lineup, cropDraft]);

  // Keep the selection and blob URLs tied to the exact render that produced them.
  const [proofs, setProofs] = useState<{ request: typeof request; frames: string[]; selected: number; failed?: boolean }>();
  useEffect(() => renderProofs(request, (index, url) => {
    setProofs(prev => {
      const same = prev?.request === request;
      const frames = same ? prev.frames.slice() : [];
      frames[index] = url;
      return { request, frames, selected: same ? prev.selected : 0 };
    });
  }, () => setProofs({ request, frames: [], selected: 0, failed: true })), [request]);

  const active = proofs?.request === request ? proofs : undefined;
  const selected = active?.selected ?? 0;
  const chosen = request.candidates[selected];
  const close = () => setContactSheetOpen(false);
  const issue = request.issue || (active?.failed && "Couldn’t develop these proofs. Close the sheet and try again.");
  function apply() {
    if (!selected || !active?.frames[selected]) return;
    commitSettings(chosen.settings, "Apply look · " + chosen.name);
    close();
  }
  function replace(slot: number, id: string) {
    setLineup(previous => {
      const next = previous.slice();
      const other = next.indexOf(id);
      if (other >= 0) next[other] = previous[slot];
      next[slot] = id;
      return next;
    });
  }

  return <ReferenceDialog wide title="Contact Sheet" eyebrow="Film & recipes" icon={<IconLayoutGrid size={16} />}
    close={close} action={issue ? undefined : { label: "Apply look", run: apply, disabled: !selected }}
    footer={!issue && <div className="flex flex-1 items-center justify-between gap-3">
      <span role="status">{selected ? chosen.kind + " · " + chosen.name : "Pick a frame or change the look below it."}</span>
      <button type="button" className="ui-focus ml-auto" onClick={close}>Cancel</button>
    </div>}>
    {issue ? <p role="alert" className="sg-reference-paper p-6 text-sm">{issue}</p> :
      <div className="sg-reference-paper sg-contacts overflow-y-auto">
        {request.candidates.map((candidate, index) => <div key={index} className="sg-contact">
          <button type="button" className="ui-focus" disabled={!active?.frames[index]}
            aria-label={"Frame " + number(index) + " · " + candidate.name} aria-pressed={index === selected}
            onClick={() => setProofs(prev => prev?.request === request ? { ...prev, selected: index } : prev)}>
            {active?.frames[index]
              // The export engine owns this local blob URL for the duration of the sheet.
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={active.frames[index]} alt="" draggable={false} />
              : <span>Developing…</span>}
            <b>{number(index)}</b>
            {selected === index && <i><IconCheck size={14} stroke={3} /></i>}
          </button>
          {index === 0 ? <strong>Current edit</strong> :
            <select aria-label={"Look for frame " + number(index)} className="ui-focus" value={candidate.id}
              onChange={event => replace(index - 1, event.target.value)}>
              {[films, recipes].map(group => <optgroup key={group[0].kind} label={group === films ? "Film at 100%" : "Recipes"}>
                {group.map(look => <option key={look.id} value={look.id}>
                  {(saved.has(look.id) ? "★ " : "") + look.name}
                </option>)}
              </optgroup>)}
            </select>}
        </div>)}
      </div>}
  </ReferenceDialog>;
}
