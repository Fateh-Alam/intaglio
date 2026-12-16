import { COMPOSITION_GUIDES, EXPORT_RECIPES, PERFORMANCE_MODES } from "../../app/editor/pageTypes";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { EFFECTS } from "../../app/editor/effects/catalog";
import { STUDIO_LOOKS } from "../../app/editor/effects/studioLooks";
import { FILM_EMULATIONS } from "../../app/lib/filmEmulations";
import { PRESETS } from "../../app/lib/presets";
import { MASK_KIND_LABEL } from "../../app/lib/maskGeometry";
import { controls, treatment } from "../../app/guide/samples";
import { paths, questions, pageKey, relatedPages } from "../../app/guide/learning";
import { appLinks } from "../../app/lib/useAppLinks";
import { lessons } from "../../app/guide/lessons";
import { byId, entries, findEntries, reference, sections } from "../../app/guide/reference";

describe("Silvergrain guide", () => {
  it("has unique, linkable, complete lessons and reference entries", () => {
    expect(byId.size).toBe(entries.length);
    for (const item of entries) {
      expect(item.id).toMatch(/^[a-z0-9_-]+$/i);
      expect(item.title.trim()).toBeTruthy();
      expect(item.steps.length, item.id).toBeGreaterThanOrEqual(3);
      expect(item.steps.every(step => step.trim().length > 12), item.id).toBe(true);
      expect(item.check.length, item.id).toBeGreaterThan(30);
      expect(JSON.stringify(item)).not.toContain("undefined");
    }
    expect(lessons.filter(entry => entry.mac).map(entry => entry.id).sort()).toEqual([
      "mac", "tour",
    ]);
    expect(byId.get("studio-exposure")).toMatchObject({ mac: false, where: "Effects → Double Exposure" });
  });

  it("teaches After Hours through the same searchable path in both editors", () => {
    const path = paths.find(p => p.id === "after-hours")!;
    const topics = [
      ["time-brush", "Darkroom", "Time Machine", "Double Exposure", "active creative effect", "Save PNG"],
      ["blind-date", "Blind Date", "Undo pick", "Put it on the box", "Deal four more"],
      ["recipe-press", "Recipe Press", "Save artwork", "Save recipe", ".slvr"],
      ["pocket-zine", "Pocket Zine", "A4", "Save PDF", "Save fold-out"],
      ["publish-edition", "Private removal key", "permission", "Firebird", "Remove with key", "Confirm removal"],
      ["recipe-shelf", "Recipe Shelf", "Remix in Recipe Press", "Use this look", "Save .slvr"],
    ];
    expect(path.ids).toEqual(topics.map(([id]) => id));
    for (const [id, query, ...steps] of topics) {
      const lesson = byId.get(id)!;
      expect(lesson.mac).toBeFalsy();
      expect(findEntries(query, "Lessons").map(page => page.id)).toContain(id);
      for (const step of steps) expect(JSON.stringify(lesson)).toContain(step);
    }
    expect(findEntries("brush", "Lessons")[0].id).toBe("brush");
    expect(byId.get("tour")?.mac).toBe(true);
  });

  it("covers each library item and offers instructions for every effect", () => {
    const collections = [EFFECTS, FILM_EMULATIONS.filter(film => film.id !== "none"), PRESETS, STUDIO_LOOKS];
    for (const [i, catalog] of collections.entries()) {
      const group = sections[i + 1];
      expect(findEntries("", group).map(entry => entry.title)).toEqual(catalog.map(entry => entry.name));
    }
    expect(reference).toHaveLength(collections.reduce((n, items) => n + items.length, 0));
    for (const effect of EFFECTS) {
      const entry = byId.get("effect-" + effect.id)!;
      expect(entry.intro.length, entry.id).toBeGreaterThan(55);
      for (const control of effect.controls) {
        expect(entry.terms?.[0][1]).toContain(effect.id === "pixel-sort" && control.key === "angle" ? "Direction" : control.label);
      }
    }
  });

  it("mentions visible Develop sliders and mask types in the tutorials", () => {
    const copy = JSON.stringify(lessons).toLowerCase();
    for (const section of ["BasicSection", "EffectsSections", "ColorMixerSection", "ColorGradingSection"]) {
      const source = readFileSync("app/editor/develop/" + section + ".tsx", "utf8");
      for (const [, name] of source.matchAll(/\blabel="([^"]+)"/g)) expect(copy).toContain(name.toLowerCase());
    }
    for (const name of Object.values(MASK_KIND_LABEL)) expect(copy).toContain(name.toLowerCase());
  });

  it("ranks direct matches and searches by problem, label or spelling", () => {
    expect(findEntries("How do I fix a yellow cast?", "Lessons").map(item => item.id)).toContain("balance");
    expect(findEntries("RIPPLE", "")[0].id).toBe("effect-ripple");
    expect(findEntries("yellow light", "Lessons").map(item => item.id)).toContain("balance");
    expect(findEntries("colour mixer", "Lessons").map(item => item.id)).toContain("mixer");
    expect(findEntries("brush", "Lessons").map(item => item.id)).toContain("brush");
    expect(findEntries("no_such_tool_xyz", "")).toEqual([]);
  });
  it("explains each command-only performance mode, guide and export preset", () => {
    const copy = JSON.stringify(lessons);
    for (const { label } of [...PERFORMANCE_MODES, ...COMPOSITION_GUIDES]) expect(copy).toContain(label);
    for (const { name } of EXPORT_RECIPES) expect(copy).toContain(name);
  });
});

it("keeps every path, cross-reference and explanation reachable", () => {
  expect(Object.keys(questions).sort()).toEqual(lessons.map(l => l.id).sort());
  for (const { id, ids } of paths) {
    expect(new Set(ids).size).toBe(ids.length);
    for (const k of ids) {
      expect(byId.has(k), k).toBe(true);
      expect(pageKey(id + "/" + k).id).toBe(k);
    }
  }
  for (const lesson of entries) for (const link of relatedPages(lesson)) {
    expect(byId.get(link.id)).toBe(link);
    expect(link).not.toBe(lesson);
  }
  expect(pageKey("unknown/bad").id).toBe("first-edit");
});

it("lets each catalog entry be adjusted without mutating the starting example", () => {
  for (const lesson of entries) {
    const sample = treatment(lesson.id);
    if (reference.includes(lesson)) expect(sample, lesson.id).toBeDefined();
    if (!sample) continue;
    const settings = sample[1];
    const before = JSON.stringify(settings);
    for (let layer = 0; layer < (settings.creativeEffects?.length || 1); layer++) {
      const knobs = controls(lesson.id, settings, layer);
      expect(knobs.length, lesson.id).toBeGreaterThan(0);
      for (const knob of knobs) {
        const context = lesson.id + " " + knob.label;
        expect(knob.value, context).toBeGreaterThanOrEqual(knob.min);
        expect(knob.value, context).toBeLessThanOrEqual(knob.max);
        const value = knob.min === knob.value ? knob.max : knob.min;
        const changed = knob.change(value);
        expect(controls(lesson.id, changed, layer).find(c => c.label === knob.label)?.value, context).toBe(value);
      }
    }
    expect(JSON.stringify(settings)).toBe(before);
  }
});

it("keeps guide navigation on an existing recovery visit and drops unrelated parameters", () => {
  const links = appLinks("https://etch.fatehalam.com/guide?recover=1&from=bookmark#brush");
  expect(links.guide).toBe("/guide?recover=1");
  expect(links.editor).toBe("/editor?recover=1");
  expect(links.sample).toBe("/editor?recover=1&sample=1&lesson=");
  for (const url of ["", "https://silvergrain.fatehalam.com/guide?recover=1", "https://etch.fatehalam.com/editor", "http://localhost:3000/guide"]) {
    expect(appLinks(url).guide).toBe("/guide");
    expect(appLinks(url).sample).toBe("/editor?sample=1&lesson=");
  }
});
