"use client";
import { PERCENT } from "../../ui/sliderValues";

import React, { useMemo, useState } from "react";
import { IconCheck, IconLayoutGrid, IconSearch } from "@tabler/icons-react";
import { FILM_EMULATIONS, type FilmEmulation } from "../../lib/filmEmulations";
import { PRESETS } from "../../lib/presets";
import { applyRecipe } from "../../lib/recipeEngine";
import { FeedbackContext } from "../../ui/Interface";
import { DevSlider } from "../../ui/DevSlider";
import type { EditorSettings } from "../../types/editor";
import { TaskThumbnail, TaskThumbnails } from "./TaskThumbnail";
import { Segmented } from "../../ui/Controls";
import { useEditorState } from "../hooks/useEditorState";
import { useShell } from "./useShell";
import { FilmCartridge, RecipeMount, useFilmVault, VaultStar } from "./FilmVault";

type Collection = "films" | "recipes" | "vault";

function LookRow({ name, detail, swatch, selected, candidate, previewing, onEnd, onPreview, onApply, film, recipeId, saved, onToggle }: {
  film?: FilmEmulation; recipeId?: string; saved: boolean; onToggle: (keyboard: boolean) => void;
  candidate?: EditorSettings; previewing: boolean; onEnd: () => void; name: string; detail: string; swatch: string; selected: boolean; onPreview: () => void; onApply: () => void }) {
  const thumbnail = candidate
    ? <TaskThumbnail settings={candidate} fallback={<span className="sg-swatch" style={{ background: swatch }} />} />
    : <span className="h-10 w-10 shrink-0 rounded-[8px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]" style={{ background: swatch }} />;
  return (
    <div className="sg-vault-entry">
      <button
        type="button"
        data-preview={previewing || undefined}
        onPointerEnter={event => { if (!candidate || event.pointerType !== "touch") onPreview(); }}
        onPointerLeave={candidate ? onEnd : undefined}
        onFocus={event => { if (!candidate || event.currentTarget.matches(":focus-visible")) onPreview(); }}
        onBlur={candidate ? onEnd : undefined}
        onClick={onApply}
        aria-pressed={selected}
        className={`sg-look-tile ui-focus group/look flex w-full items-center gap-3 rounded-[10px] p-1.5 pr-2.5 text-left transition-colors ${selected ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"}`}
      >
        {recipeId ? <RecipeMount recipeId={recipeId}>{thumbnail}</RecipeMount> : thumbnail}
        {film && film.id !== "none" && <FilmCartridge film={film} />}
        <span className="sg-look-caption min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium text-[var(--ui-text)]">{name}</span>
          <span className="block truncate text-[11px] text-[var(--ui-text-3)]">{previewing ? "Preview" : detail}</span>
        </span>
        {selected && <IconCheck size={15} stroke={2.2} className="shrink-0 text-[var(--ui-accent-strong)]" />}
      </button>
      {film?.id !== "none" && (
        <VaultStar name={name + (film ? " stock" : " recipe")} saved={saved} onToggle={onToggle} />
      )}
    </div>
  );
}

/** Browse film stocks and recipes; hover previews on the photo, click applies. */
export function LooksTab() {
  const { settings, updateSettings, handleApplyRecipe } = useEditorState();
  const shell = useShell();
  const personality = React.useContext(FeedbackContext);
  const [collection, setCollection] = useState<Collection>("films");
  const [query, setQuery] = useState("");

  const vault = useFilmVault();
  const inVault = collection === "vault";
  // A recipe may include a film. Keep the amount knob on the item chosen last.
  const [amountKind, setAmountKind] = useState<"film" | "recipe">("recipe");
  const search = React.useRef<HTMLInputElement>(null);
  const library = React.useRef<HTMLDivElement>(null);
  const favorite = (id: string) => ({
    saved: vault.saved.has(id),
    onToggle: (keyboard: boolean) => {
      shell.setPreview(null);
      personality?.prepare();
      personality?.play("key");
      vault.toggle(id);
      if (inVault && keyboard) search.current?.focus({ preventScroll: true });
    },
  });

  const films = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const matches = FILM_EMULATIONS.filter((film) =>
      (!inVault || vault.saved.has("film:" + film.id)) &&
      (!needle || `${film.name} ${film.category} ${film.bestFor} ${film.description}`.toLowerCase().includes(needle)));
    return matches.reduce<Record<string, FilmEmulation[]>>((groups, film) => {
      (groups[inVault ? "Film stocks" : film.category] ??= []).push(film);
      return groups;
    }, {});
  }, [query, inVault, vault.saved]);

  const recipes = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return PRESETS.filter((recipe) =>
      (!inVault || vault.saved.has("recipe:" + recipe.id)) &&
      (!needle || `${recipe.name} ${recipe.description} ${recipe.tags.join(" ")}`.toLowerCase().includes(needle)));
  }, [query, inVault, vault.saved]);

  const strength = settings.filmEmulation === "none" ? 1 : settings.filmEmulationStrength;
  const filmPatch = (film: FilmEmulation) => ({ filmEmulation: film.id, filmEmulationStrength: strength });
  const selectedFilm = FILM_EMULATIONS.find(film => film.id === settings.filmEmulation && film.id !== "none");
  const selectedRecipe = PRESETS.find(recipe => recipe.id === settings.appliedRecipeId);
  const showRecipe = selectedRecipe && (collection === "recipes" ||
    (inVault && (amountKind === "recipe" || !selectedFilm)));
  const candidates = useMemo(() => {
    const samples = new Map<string, EditorSettings>();
    if (collection !== "recipes") {
      for (const film of FILM_EMULATIONS) samples.set(film.id, { ...settings, filmEmulation: film.id, filmEmulationStrength: strength });
    }
    if (collection !== "films") {
      for (const recipe of PRESETS) samples.set(recipe.id, applyRecipe(settings, recipe, recipe.intensityDefault ?? 1));
    }
    return samples;
  }, [collection, settings, strength]);

  const { setPreview } = shell;
  React.useEffect(() => () => {
    if (candidates.size) setPreview(current => current && Array.from(candidates.values()).includes(current) ? null : current);
  }, [candidates, setPreview]);
  const audition = (id: string) => ({
    candidate: candidates.get(id),
    previewing: candidates.get(id) === shell.preview,
    onEnd: () => setPreview(current => current === candidates.get(id) ? null : current),
  });

  return (
    <div className="sg-looks flex h-full flex-col" onPointerLeave={() => shell.setPreview(null)}>
      <div className="space-y-2 px-3 pb-2 pt-1">
        <Segmented
          label="Look collections"
          value={collection}
          onChange={(value) => {
            if (value !== collection) {
              setCollection(value);
              setQuery("");
              shell.setPreview(null);
              library.current?.scrollTo(0, 0);
            }
          }}
          options={[{ id: "films", label: "Film stocks" }, { id: "recipes", label: "Recipes" }, { id: "vault", label: "Film Vault" }]}
        />
        <label className="sg-tool-search flex h-8 items-center gap-2 rounded-[8px] bg-black/30 px-2.5 ring-1 ring-inset ring-[var(--ui-line)] focus-within:ring-[var(--ui-accent)]">
          <IconSearch size={14} className="text-[var(--ui-text-3)]" />
          <input
            ref={search}
            aria-label={inVault ? "Search Film Vault" : collection === "films" ? "Search films" : "Search recipes"}
            value={query}
            onChange={(event) => { setPreview(null); setQuery(event.target.value); library.current?.scrollTo(0, 0); }}
            placeholder={inVault ? "Search favourites" : collection === "films" ? "Search films, moods, uses" : "Search recipes"}
            className="h-full min-w-0 flex-1 bg-transparent text-[12px] text-[var(--ui-text)] outline-none placeholder:text-[var(--ui-text-3)]"
          />
          {inVault && <span className="sg-vault-count" role="status">{vault.saved.size} saved</span>}
        </label>
        <button type="button" className="sg-vault-compare ui-focus" onClick={() => {
          shell.setPreview(null);
          shell.setAfter(collection==="films"?"blind":inVault?"shelf":"press");
        }}>{collection==="films"?"Blind Date · Compare films":inVault?"Community Recipe Shelf":"Recipe Press · Make a box"}</button>
        {inVault && <button type="button" className="sg-vault-compare ui-focus" onClick={() => {
          shell.setPreview(null);
          shell.setContactSheetOpen(true);
        }}>
          <IconLayoutGrid size={15} /> Compare on Contact Sheet
        </button>}
        {vault.temporary && <p role="status" className="sg-vault-note">Storage unavailable. Favourites last until you close Looks.</p>}
      </div>
      <TaskThumbnails bothInterfaces>
        <div ref={library} className="sg-look-library ui-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-4" data-collection={collection}>
          {collection !== "recipes" && (
            Object.entries(films).map(([category, items]) => (
              <div key={category} className="sg-look-group mb-2" data-original={category === "Original" || undefined}>
                <div className="sg-task-label sticky top-0 z-10 bg-[var(--ui-panel)] px-1.5 py-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--ui-text-3)]">{category}</div>
                {items.map((film) => (
                  <LookRow
                    key={film.id}
                    film={film}
                    {...favorite("film:" + film.id)}
                    {...audition(film.id)}
                    name={film.name}
                    detail={film.id === "none" ? "No film emulation" : film.bestFor}
                    swatch={film.swatch}
                    selected={settings.filmEmulation === film.id}
                    onPreview={() => shell.setPreview(candidates.get(film.id) ?? { ...settings, ...filmPatch(film) })}
                    onApply={() => { shell.setPreview(null); setAmountKind("film"); updateSettings(filmPatch(film), `Film: ${film.name}`); }}
                  />
                ))}
              </div>
            ))
          )}
          {collection !== "films" && recipes.length > 0 && (
            <div className="sg-look-group">
              {inVault && <div className="sg-task-label sticky top-0 z-10 bg-[var(--ui-panel)] px-1.5 py-2 text-[10.5px] font-medium uppercase tracking-[0.08em] text-[var(--ui-text-3)]">Recipes</div>}
              {recipes.map((recipe) => (
                <LookRow
                  key={recipe.id}
                  recipeId={personality ? recipe.id : undefined}
                  {...favorite("recipe:" + recipe.id)}
                  {...audition(recipe.id)}
                  name={recipe.name}
                  detail={recipe.description}
                  swatch={FILM_EMULATIONS.find((film) => film.id === recipe.settings.film?.filmEmulation)?.swatch ?? "linear-gradient(135deg,#3a3a3e,#6a6a70)"}
                  selected={settings.appliedRecipeId === recipe.id}
                  onPreview={() => shell.setPreview(candidates.get(recipe.id) ?? applyRecipe(settings, recipe, recipe.intensityDefault ?? 1))}
                  onApply={() => { shell.setPreview(null); setAmountKind("recipe"); handleApplyRecipe(recipe.id, recipe.intensityDefault ?? 1); }}
                />
              ))}
            </div>
          )}
          {inVault && !Object.keys(films).length && !recipes.length && (
            <p className="sg-vault-note py-8 text-center" role="status">
              {vault.saved.size ? "No favourites match “" + query + "”." : "Star a film stock or recipe to keep it here on this device."}
            </p>
          )}
          {collection === "films" && Object.keys(films).length === 0 && <p className="px-2 py-8 text-center text-[12px] text-[var(--ui-text-3)]">No films match “{query}”.</p>}
          {collection === "recipes" && recipes.length === 0 && <p className="px-2 py-8 text-center text-[12px] text-[var(--ui-text-3)]">No recipes match “{query}”.</p>}
        </div>
      </TaskThumbnails>
      {(collection === "films" || (inVault && !showRecipe)) && selectedFilm && (
        <div className="sg-look-amount ui-scroll max-h-[45%] shrink-0 overflow-y-auto px-3 py-2" onPointerEnter={() => shell.setPreview(null)}>
          <DevSlider label={selectedFilm.name} value={strength} defaultValue={1} min={0} max={1}
            onChange={filmEmulationStrength => updateSettings({ filmEmulationStrength }, "Film Amount")}
            display={PERCENT} hint="Amount of the applied film stock" />
          <details className="mt-1">
            <summary className="ui-focus cursor-pointer py-1 text-[11px] text-[var(--ui-text-2)]">Grain &amp; halation</summary>
            <DevSlider label="Film grain" value={settings.grain} min={0} max={0.5} defaultValue={0}
              display={{ scale: 200, suffix: "%" }} onChange={grain => updateSettings({ grain }, "Film grain")} />
            <DevSlider label="Film halo" value={settings.halation} min={0} max={2} defaultValue={0}
              display={{ scale: 50, suffix: "%" }} onChange={halation => updateSettings({ halation }, "Film halo")} />
          </details>
        </div>
      )}
      {showRecipe && selectedRecipe && (
        <div className="sg-look-amount px-3 py-2" onPointerEnter={() => shell.setPreview(null)}>
          <DevSlider label={selectedRecipe.name} value={settings.recipeIntensity} defaultValue={selectedRecipe.intensityDefault}
            min={0} max={1} onChange={amount => handleApplyRecipe(selectedRecipe.id, amount)}
            display={PERCENT} hint="Reapply this recipe at the chosen strength" />
        </div>
      )}
    </div>
  );
}
