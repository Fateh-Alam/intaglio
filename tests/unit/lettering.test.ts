import { describe, expect, it } from "vitest";
import { dies } from "../../app/editor/text/dies";
import { direct, posters, roles } from "../../app/editor/text/director";
import { cutWidth, firebirdPaths } from "../../app/editor/text/firebird";
import { placeStamp } from "../../app/editor/text/placement";
import {
  cuts,
  duplicate,
  finishes,
  hasInk,
  makeSticker,
  makeText,
  moveLayer,
  stickers,
} from "../../app/editor/text/stickers";
import {
  applyCase,
  drawLayer,
  fontString,
  graphemes,
  layoutLayer,
  layoutTitles,
  type Measure,
} from "../../app/editor/text/titleEngine";
import {
  DEFAULT_TITLES,
  resolveStyle,
  TITLE_CARDS,
  type Finish,
  type TitleLayer,
} from "../../app/editor/text/titleModel";

const measure: Measure = (text, font) => (graphemes(text).length * Number(/([\d.]+)px/.exec(font)![1])) / 2;
const layout = (layer: TitleLayer, aspect = 1, width = 1000) => layoutLayer(layer, width, width / aspect, measure);
const sticker = (name: string) =>
  makeSticker(
    stickers.find((item) => item.name === name)!,
    name,
  );

describe("the lettering sheet", () => {
  it("preserves the requested words in editable text and exposes each die", () => {
    const inventory = stickers.map((item) => item.text.replace(/\s+/g, " ").toLowerCase().replace(/[.!]$/, ""));
    expect(inventory).toEqual(
      expect.arrayContaining([
        "noice",
        "good scnz",
        "daymn",
        "gawd daymn",
        "obv",
        "duh",
        "jio",
        "#glitch",
        "glitch in the matrix",
        "zindalash",
        "paradox",
        "jahaaz",
        "brandnewday",
        "lmao",
        "lol",
      ]),
    );
    expect(new Set(stickers.map((item) => item.name)).size).toBe(stickers.length);
    expect(new Set(stickers.map((item) => item.cut))).toEqual(new Set(Object.keys(cuts)));
    expect(sticker("BrandNewDay").text).toBe("BrandNewDay");
  });

  it("uses the original Firebird optical widths and custom outlines across A–Z and 0–9", () => {
    for (const char of "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") {
      expect(firebirdPaths[char]).toMatch(/^M.+Z$/);
      expect(cutWidth(char.toLowerCase())).toBeGreaterThan(0);
    }
    const { lines, px } = layout(sticker("Firebird"));
    expect(lines).toHaveLength(2);
    expect(lines[0].width / px).toBeCloseTo(2.41);
    expect(lines[1].width / px).toBeCloseTo(2.46);
    expect(lines[1].runs[0].glyphs?.map((g) => g.char)).toEqual(["B", "I", "R", "D"]);
  });

  it.each([9 / 16, 4 / 5, 1, 16 / 9, 2.39])(
    "keeps all initial stickers in frame and resolution-independent at aspect %s",
    (aspect) => {
      for (const item of stickers) {
        const layer = placeStamp(makeSticker(item, item.name, aspect), [], aspect, measure);
        const proof = layout(layer, aspect, 320);
        const print = layout(layer, aspect, 6400);
        expect(proof.px, item.name).toBeGreaterThan(0);
        expect(print.px, item.name).toBeCloseTo(20 * proof.px, 6);
        for (const key of ["x0", "x1", "y0", "y1"] as const) {
          expect(proof.bounds[key], item.name).toBeGreaterThanOrEqual(0);
          expect(proof.bounds[key], item.name).toBeLessThanOrEqual(1);
          expect(print.bounds[key], item.name).toBeCloseTo(proof.bounds[key], 7);
        }
        if (item.cut !== "none") {
          const [, maxWidth, maxHeight] = dies[item.cut];
          expect(proof.typeBox.width).toBeLessThanOrEqual(proof.diameter * maxWidth + 1e-6);
          expect(proof.typeBox.height + Math.abs(proof.rise)).toBeLessThanOrEqual(
            proof.diameter * maxHeight + 1e-6,
          );
        }
      }
    },
  );

  it("finds space for a second sticker, ignoring hidden layers and leaving earlier artwork alone", () => {
    const fire = sticker("Firebird");
    const seal = sticker("Noice!");
    const before = structuredClone([fire, seal]);
    const placed = placeStamp(seal, [fire], 0.8, measure);
    const a = layout(fire, 0.8).bounds,
      b = layout(placed, 0.8).bounds;
    expect(a.x1 <= b.x0 || b.x1 <= a.x0 || a.y1 <= b.y0 || b.y1 <= a.y0).toBe(true);
    expect(placeStamp(seal, [{ ...fire, enabled: false }], 0.8, measure)).toEqual(seal);
    expect([fire, seal]).toEqual(before);
  });

  it("keeps an empty backing visible while omitting hidden layers and empty free type", () => {
    const badge = { ...sticker("Noice!"), text: "" };
    const layers = [badge, { ...makeText("blank"), text: " " }, { ...sticker("Firebird"), enabled: false }];
    expect(layoutTitles({ ...DEFAULT_TITLES, layers }, 400, 600, measure).map((l) => l.id)).toEqual([badge.id]);
  });

  it("duplicates a locked design as an editable copy and reorders without mutating the original array", () => {
    const locked = { ...sticker("Noice!"), locked: true, x: 0.99, y: 0.99 };
    const copy = duplicate(locked, "another");
    expect(copy).toMatchObject({ id: "another", text: locked.text, locked: false, enabled: true });
    expect(copy.x).toBeLessThan(0.99);
    expect(copy.y).toBeLessThan(0.99);
    const layers = [locked, copy];
    expect(moveLayer(layers, locked.id, 1)).toBe(layers);
    expect(moveLayer(layers, copy.id, 1)).toBe(layers);
    expect(moveLayer(layers, copy.id, -1)).toEqual([copy, locked]);
    expect(layers).toEqual([locked, copy]);
  });
});

describe("type geometry", () => {
  it("rotates physical rather than normalized bounds around the same off-center anchor", () => {
    const base = { ...sticker("jahaaz"), x: 0.23, y: 0.64, rotation: 0 };
    const a = layout(base, 0.5);
    const b = layout({ ...base, rotation: -90 }, 0.5);
    expect((b.bounds.x0 + b.bounds.x1) / 2).toBeCloseTo(base.x);
    expect((b.bounds.y0 + b.bounds.y1) / 2).toBeCloseTo(base.y);
    expect((b.bounds.x1 - b.bounds.x0) * 1000).toBeCloseTo(a.box.height);
    expect((b.bounds.y1 - b.bounds.y0) * 2000).toBeCloseTo(a.box.width);
  });

  it("fits hand-broken long lines without introducing extra breaks", () => {
    const base = {
      ...makeText("lines"),
      text: "One\nTwo words or a single very long word",
      maxWidth: 0.33,
      fit: true,
    };
    const fitted = layout(base);
    expect(fitted.lines).toHaveLength(2);
    expect(fitted.typeBox.width).toBeCloseTo(330);
    expect(fitted.px).toBeLessThan(base.size * 1000);
  });

  it("bends grapheme clusters without splitting accents, flags or emoji sequences", () => {
    const text = "A\u0301🇵🇰👩🏽‍🎨";
    const layer = { ...makeText("mixed"), text, overrides: { bend: 0.6, tracking: 0.02 } };
    const up = layout(layer);
    const down = layout({ ...layer, overrides: { ...layer.overrides, bend: -0.6 } });
    expect(up.lines[0].runs[0].glyphs?.map((g) => g.char)).toEqual(["A\u0301", "🇵🇰", "👩🏽‍🎨"]);
    expect(up.rise).toBeGreaterThan(0);
    expect(up.rise).toBeCloseTo(-down.rise);
    expect(up.box.height).toBeCloseTo(down.box.height);
    expect(applyCase("ÉCOLE 24", "lower")).toBe("école 24");
  });

  it("leaves joining scripts in one shaped run even with tracking and bend requested", () => {
    const title = { ...makeText("urdu"), text: "زندہ", overrides: { tracking: 0.4, bend: 0.6 } };
    const result = layout(title);
    expect(result.lines[0].runs[0]).toMatchObject({ text: title.text, tracking: 0 });
    expect(result.lines[0].runs[0].glyphs).toBeUndefined();
    expect(result.rise).toBe(0);
  });

  it("respects bundled weight ranges and retains custom families", () => {
    expect(fontString({ font: "book", weight: 900, italic: true }, 32)).toContain("italic 500");
    expect(fontString({ font: "display", weight: 200, italic: false }, 32)).toContain("400 ");
    expect(fontString({ font: "custom:User Face", weight: 600, italic: false }, 32)).toContain('"User Face"');
  });
});

describe("editable compositions", () => {
  it("retains independent layers, captions and edited roles across every Director preset", () => {
    const extra = sticker("Noice!");
    const caption = {
      ...DEFAULT_TITLES.layers.find((l) => l.id === "caption")!,
      enabled: true,
      text: "Stay here.",
    };
    const initial = direct(DEFAULT_TITLES, posters[0], 0.8);
    const user = {
      ...initial,
      layers: initial.layers
        .map((l) => (l.id === "caption" ? caption : { ...l, text: "Edited " + l.id }))
        .concat(extra),
    };
    const original = structuredClone(user);
    for (const preset of posters) {
      const again = direct(direct(user, preset, 0.8), preset, 0.8);
      const ids = again.layers.map((l) => l.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(again.layers).toContainEqual(caption);
      expect(again.layers).toContainEqual(extra);
      for (const [id] of roles) {
        expect(again.layers.find((l) => l.id === id)).toMatchObject({ text: "Edited " + id, enabled: true });
      }
    }
    expect(user).toEqual(original);
  });

  it("keeps edited words even when they coincide with another poster’s example", () => {
    const first = direct(DEFAULT_TITLES, posters[0], 0.8);
    const modified = {
      ...first,
      layers: first.layers.map((l) =>
        l.id === "title"
          ? { ...l, text: "Midnight" }
          : l.id === "director-tagline"
            ? { ...l, text: "From Lahore" }
            : l,
      ),
    };
    const same = direct(
      modified,
      posters.find((p) => p.title === "Midnight")!,
      0.8,
    );
    const card = TITLE_CARDS[0].apply(same, 0.8);
    expect(card.layers.find((l) => l.id === "director-tagline")?.enabled).toBe(false);
    const next = direct(card, posters[1], 0.8);
    expect(next.layers.find((l) => l.id === "title")?.text).toBe("Midnight");
    expect(next.layers.find((l) => l.id === "director-tagline")).toMatchObject({
      text: "From Lahore",
      enabled: true,
    });
  });

  it("does not replace locked copy or a duplicated role when switching cards", () => {
    const locked = { ...DEFAULT_TITLES.layers[0], enabled: true, locked: true, text: "Own title", rotation: 17 };
    const extra = duplicate(locked, "double");
    const doc = { ...DEFAULT_TITLES, layers: [locked, ...DEFAULT_TITLES.layers.slice(1), extra] };
    for (const result of [
      ...TITLE_CARDS.map((card) => card.apply(doc, 0.8)),
      ...posters.map((p) => direct(doc, p, 0.8)),
    ]) {
      expect(result.layers).toContainEqual(locked);
      expect(result.layers).toContainEqual(extra);
    }
  });

  it.each([0.56, 1, 1.85, 2.06, 2.39, 4])("avoids zero-size cinema captions even at aspect %s", (aspect) => {
    for (const card of TITLE_CARDS) {
      const result = card.apply(DEFAULT_TITLES, aspect);
      expect(result.layers.some(hasInk)).toBe(true);
      for (const layer of result.layers.filter(hasInk)) {
        expect(layout(layer, aspect).px, card.name).toBeGreaterThan(0);
      }
    }
  });
});

describe("print finishes", () => {
  // Record the ink decisions without requiring a browser's rasterizer.
  function render(layer: TitleLayer) {
    const fills: { text: string; color: unknown }[] = [];
    const outlines: unknown[] = [];
    const stops: string[] = [];
    let depth = 0;
    const context = {
      fillStyle: "",
      strokeStyle: "",
      letterSpacing: "0px",
      save() {
        depth++;
      },
      restore() {
        depth--;
      },
      translate() {},
      rotate() {},
      transform() {},
      beginPath() {},
      rect() {},
      clip() {},
      fillText(text: string) {
        fills.push({ text, color: this.fillStyle });
      },
      strokeText() {
        outlines.push(this.strokeStyle);
      },
      createLinearGradient() {
        return {
          addColorStop(_: number, color: string) {
            stops.push(color);
          },
        };
      },
    };
    drawLayer(context as unknown as CanvasRenderingContext2D, layer, layout(layer));
    expect(depth).toBe(0);
    return { fills, outlines, stops };
  }

  it("keeps the credit role ink separate from the cast ink", () => {
    const layer = {
      ...DEFAULT_TITLES.layers.find((l) => l.kind === "credits")!,
      enabled: true,
      text: "directed by FIRST LAST  music by SECOND LAST",
      overrides: { accent: "#abcd00", color: "#ffeedd", tracking: 0, glow: 0 },
    };
    const runs = layout(layer).lines[0].runs;
    expect(runs.map((run) => run.groupStart)).toEqual([false, false, true, false]);
    expect(runs[0].px).toBeLessThan(runs[1].px);
    const { fills } = render(layer);
    expect(
      fills
        .filter((item) => item.color === "#abcd00")
        .map((item) => item.text)
        .join(""),
    ).toBe("DIRECTED BYMUSIC BY");
    expect(fills.filter((item) => item.color === "#ffeedd").map((item) => item.text)).toEqual([
      "FIRST LAST",
      "SECOND LAST",
    ]);
  });

  it("uses distinct plate, stroke, offset and gradient passes without changing line breaks", () => {
    const color = "#ffee22",
      secondary = "#c033bb",
      edge = "#123abc";
    for (const finish of Object.keys(finishes) as Finish[]) {
      const layer = {
        ...makeText("sample"),
        text: "Ink",
        overrides: { finish, color, secondary, edge, depth: 0.1, tracking: 0, shadow: 0, glow: 0 },
      };
      expect(resolveStyle(layer)).toMatchObject(layer.overrides);
      expect(layout(layer).lines).toHaveLength(1);
      const { fills, outlines, stops } = render(layer);
      const inks = fills.map((f) => f.color);
      if (finish === "solid") expect(inks).toEqual([color]);
      if (finish === "hollow") {
        expect(inks).toEqual([]);
        expect(outlines).toContain(color);
      }
      if (finish === "glitch") {
        expect(inks).toEqual(expect.arrayContaining([edge, secondary]));
        expect(inks.filter((v) => v === color)).toHaveLength(4);
      }
      if (finish === "echo") expect(inks).toEqual([edge, secondary, color]);
      if (finish === "vinyl" || finish === "firebird")
        expect(outlines).toEqual(expect.arrayContaining([secondary, edge]));
      if (finish === "gradient") expect(stops).toEqual([color, secondary]);
      if (finish === "lift") {
        expect(inks).toEqual(expect.arrayContaining([edge, secondary]));
        expect(inks.at(-1)).toBe(color);
      }
    }
  });
});
