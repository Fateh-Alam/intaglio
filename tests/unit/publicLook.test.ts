import { expect, test } from "vitest";
import { auditControls } from "../../app/engine-audit/auditControls";
import { createEffect } from "../../app/editor/effects/settings";
import { createLookLayers, STUDIO_LOOKS } from "../../app/editor/effects/studioLooks";
import { DEFAULT_SETTINGS } from "../../app/editor/pageTypes";
import { DEFAULT_STOCK } from "../../app/editor/studio/model";
import { applyEdition, publicLook, readBox, submission, type PublicLook, type Submission } from "../../app/lib/editions";
import { PRESETS } from "../../app/lib/presets";
import { applyRecipe } from "../../app/lib/recipeEngine";

const base: Submission = {
  design: { title: "Red light", variant: 1, paper: 3 },
  author: "Silvergrain", parent: null, look: DEFAULT_SETTINGS,
};

test("portable box data is optional and only contains artwork choices and attribution", () => {
  const parent="f".repeat(32);
  const design=base.design;
  expect(readBox({design:{...design,url:"private"},parent,key:"private"})).toEqual({design,parent});
  expect(readBox({design,parent:null})).toEqual({design,parent:null});
  for (const box of [undefined, null, {}, {design,parent:"unknown"}, {design:{...design,variant:3},parent}])
    expect(readBox(box)).toBeUndefined();
});

function roundTrip(look: PublicLook, name: string) {
  const published = submission({ ...base, look });
  const text = JSON.stringify(published);
  // The client and worker must agree exactly on the public payload.
  expect(JSON.stringify(submission(JSON.parse(text))), name).toBe(text);
  expect(JSON.stringify(publicLook(applyEdition(DEFAULT_SETTINGS, published.look))), name)
    .toBe(JSON.stringify(published.look));
}

test("every audited control can reach both endpoints without breaking publication", () => {
  for (const control of auditControls()) {
    for (const value of [control.min, control.max]) {
      roundTrip({ ...DEFAULT_SETTINGS, ...control.patch(value) }, control.id + " " + value);
    }
  }
});

test("all bundled looks, extended Film Lab and full white balance ranges round-trip", () => {
  for (const preset of PRESETS) roundTrip(applyRecipe(DEFAULT_SETTINGS, preset, 1), preset.name);
  for (const look of STUDIO_LOOKS) roundTrip({ ...DEFAULT_SETTINGS, creativeEffects: createLookLayers(look) }, look.name);
  for (const temperature of [-4, 2.4]) {
    roundTrip({ ...DEFAULT_SETTINGS, filmStock: DEFAULT_STOCK, temperature, grain: 1, filmGamma: 2, halationRadius: 4 }, "Studio");
  }
});

test("only explicit edition data and global controls cross the boundary", () => {
  const ink = createEffect("characters", "PRIVATE-ID");
  const source = {
    ...DEFAULT_SETTINGS, brightness: 1.6, rotate: 23,
    filmStock: { ...DEFAULT_STOCK, name: "PRIVATE-STOCK" },
    privatePath: "PRIVATE-PHOTO", appliedRecipeId: "PRIVATE-RECIPE",
    secondExposure: { assetId: "PRIVATE-OVERLAY" },
    masks: [{ id: "PRIVATE-MASK" }], adjustmentLayers: [{ name: "PRIVATE-LAYER" }],
    creativeEffects: [
      { ...ink, glyphs: "PRIVATE-LETTERING", nested: "PRIVATE-EXTRA" },
      { ...ink, maskPlateId: "PRIVATE-MASK" },
      { ...ink, enabled: false },
    ],
  } as unknown as PublicLook;
  const draft = { ...base, look: source, source: "PRIVATE-FILE", design: { ...base.design, src: "PRIVATE-SRC" } };
  const published = submission(draft);
  expect(JSON.stringify(published)).not.toContain("PRIVATE");
  expect(published.look.creativeEffects).toEqual([{ ...ink, id: "edition-0" }]);
  expect(published.look.filmStock).toEqual({ ...DEFAULT_STOCK, name: "Edition stock" });
  expect(published.look.brightness).toBe(1.6);
  expect(published.look).not.toHaveProperty("rotate");
  expect(published.look).not.toHaveProperty("crop");
  expect(published.look).not.toHaveProperty("secondExposure");
});

test("a masked effect keeps its identity even when a second edition is applied", () => {
  const original = { ...createEffect("bloom", "edition-0"), maskPlateId: "brush" };
  const other = createEffect("noir", "replace");
  const next = applyEdition({ ...DEFAULT_SETTINGS, creativeEffects: [original, other] },
    { creativeEffects: [createEffect("grunge", "unknown")] });
  expect(next.creativeEffects).toHaveLength(2);
  expect(next.creativeEffects[0].effect).toBe("grunge");
  expect(next.creativeEffects[0].id).not.toBe(original.id);
  expect(next.creativeEffects[1]).toBe(original);
});

test("editions reject invalid numbers, switches and film or palette choices", () => {
  const bad = [
    { brightness: 5.1 }, { filmGamma: 0 }, { halationRadius: 4.2 }, { grain: 1.1 },
    { temperature: -4.01 }, { saturation: -1.1 }, { tint: Infinity }, { sharpness: NaN },
    { hslRedHue: 1.01 }, { filmEmulationStrength: -.5 }, { aberration: .021 },
    { filmEmulation: "missing" }, { filmBorder: "false" },
    { creativeEffects: [{ ...createEffect("noir", "fx"), palette: "missing" }] },
    { creativeEffects: [{ ...createEffect("noir", "fx"), customPalette: ["not-colour", "#ffffff"] }] },
    { creativeEffects: Array.from({length: 25}, () => createEffect("bloom", "fx")) },
    { colorGrading: { ...DEFAULT_SETTINGS.colorGrading, shadows: { h: 10, s: .1, l: .1 } } },
  ];
  for (const settings of bad) expect(() => publicLook(settings as PublicLook)).toThrow();
});

test("curves accept negative slopes but reject repeated or unordered x and out-of-range points", () => {
  const check = (x: number, y: number) => publicLook({ curvePoints: {
    ...DEFAULT_SETTINGS.curvePoints,
    master: [{ x: .2, y: 1 }, { x, y }, { x: .9, y: 0 }],
  } });
  expect(() => check(.5, .4)).not.toThrow();
  for (const x of [.1, .2, .9, 1]) expect(() => check(x, .4)).toThrow();
  expect(() => check(.5, 1.1)).toThrow();
});

test("the box, creator and parent must match the published format", () => {
  expect(() => submission({ ...base, author: " " })).toThrow();
  expect(() => submission({ ...base, parent: "abc" })).toThrow();
  expect(() => submission({ ...base, look: {} })).toThrow();
  for (const change of [{ paper: 5 }, { variant: -1 }, { title: "a".repeat(25) },
    { title: "<title>" }, { title: "unpaired\ud800" }]) {
    expect(() => submission({ ...base, design: { ...base.design, ...change } })).toThrow();
  }
});
