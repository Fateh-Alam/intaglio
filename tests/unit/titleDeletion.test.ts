import { describe, expect, it } from "vitest";
import { DEFAULT_TEXT_OVERLAY } from "../../app/components/CinematicTextOverlay";
import { duplicate, hasInk, makeSticker, makeText, restyle, stickers } from "../../app/editor/text/stickers";
import { atTime, readCues, setCues, trackEnd } from "../../app/editor/text/subtitles";
import {
  DEFAULT_LAYERS, DEFAULT_TITLES, TITLE_CARDS, hasVisibleTitles, isEmptyTitleSlot,
  removeTitleLayer, resolveTitles,
} from "../../app/editor/text/titleModel";

describe("deleting text and stickers", () => {
  it("removes added objects by ID without changing the previous frame or its stacking order", () => {
    const badge = makeSticker(stickers[0], "stamp");
    const copy = duplicate(DEFAULT_LAYERS[0], "copy");
    const words = makeText("words");
    const doc = { ...DEFAULT_TITLES, layers: [badge, copy, words], scrim: 0.45 };
    const next = removeTitleLayer(doc, copy.id);
    expect(next.layers).toEqual([badge, words]);
    expect(next.layers[0]).toBe(badge);
    expect(next.layers[1]).toBe(words);
    expect(next.matte).toBe(doc.matte);
    expect(next.scrim).toBe(doc.scrim);
    expect(doc.layers).toEqual([badge, copy, words]);
    const empty = removeTitleLayer(removeTitleLayer(next, badge.id), words.id);
    expect(empty.layers).toEqual([]);
    expect(resolveTitles({ ...DEFAULT_TEXT_OVERLAY, titles: empty })).toBe(empty);
    expect(hasVisibleTitles(empty)).toBe(false);
  });

  it("does not create edits for locked or missing objects", () => {
    const doc = { ...DEFAULT_TITLES, layers: [DEFAULT_LAYERS[0], makeText("extra")].map(layer =>
      ({ ...layer, enabled: true, locked: true })) };
    for (const id of ["title", "extra", "missing"]) expect(removeTitleLayer(doc, id)).toBe(doc);
  });

  it.each(DEFAULT_LAYERS)("resets a remixed $id without leaving sticker ink or stale copy", base => {
    const badge = makeSticker(stickers[0], "stamp");
    const changed = { ...restyle(base, badge), text: "Discarded", rotation: 18, label: "My edit" };
    const doc = { ...DEFAULT_TITLES, layers: [changed] };
    const next = removeTitleLayer(doc, base.id);
    expect(next.layers).toEqual([{ ...base, text: "", enabled: false, overrides: {} }]);
    expect(next.layers[0].overrides).not.toBe(base.overrides);
    expect(isEmptyTitleSlot(next.layers[0])).toBe(true);
    expect(hasInk(next.layers[0])).toBe(false);
    expect(removeTitleLayer(next, base.id)).toBe(next);
    expect(doc.layers[0].text).toBe("Discarded");
  });

  it("drops all caption timing and keeps the original cues available to Undo", () => {
    const track = [{ start: 0, end: 1, text: "Old" }, { start: 1, end: 4, text: "New" }];
    const caption = { ...DEFAULT_LAYERS[1], ...setCues(track, 1), text: "Last edit" };
    const doc = { ...DEFAULT_TITLES, layers: [caption] };
    const next = removeTitleLayer(doc, "caption");
    expect(trackEnd(next)).toBe(0);
    expect(readCues(next.layers[0])).toEqual([]);
    expect(atTime(next, 0.5).layers.some(hasInk)).toBe(false);
    expect(atTime(doc, 0.5).layers[0].text).toBe("Old");
    expect(atTime(doc, 2).layers[0].text).toBe("Last edit");
    expect(trackEnd(doc)).toBe(4);
  });

  it("keeps deleted legacy lettering blank on reopen and gives a fresh card its own copy", () => {
    const legacy = { ...DEFAULT_TEXT_OVERLAY, subtitleEnabled: true, subtitleText: "Never restore this" };
    const cleared = removeTitleLayer(resolveTitles(legacy), "title");
    const reopened = resolveTitles({ ...legacy, titles: JSON.parse(JSON.stringify(cleared)) });
    expect(reopened.layers.some(hasInk)).toBe(false);
    const location = TITLE_CARDS.find(card => card.id === "location")!.apply(reopened, 0.8);
    expect(isEmptyTitleSlot(location.layers.find(layer => layer.id === "title")!)).toBe(true);
    const highway = TITLE_CARDS.find(card => card.id === "highway")!.apply(location, 0.8);
    expect(highway.layers.find(layer => layer.id === "title")).toMatchObject({
      enabled: true, text: DEFAULT_LAYERS[0].text,
    });
  });
});
