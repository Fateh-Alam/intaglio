import { describe, expect, it } from "vitest";
import { atTime, parseSrt, readCues, setCues, toSrt, trackEnd } from "../../app/editor/text/subtitles";
import { DEFAULT_TITLES } from "../../app/editor/text/titleModel";

const cues = [
  { start: 0.125, end: 1.5, text: "One\nmore take." },
  { start: 2, end: 3.25, text: "Here." },
  { start: 3599.999, end: 3601.123, text: "ابھی" },
];
const caption = { ...DEFAULT_TITLES.layers[1], ...setCues(cues, 1) };
const doc = { ...DEFAULT_TITLES, layers: [caption] };

describe("subtitle tracks", () => {
  it("round-trips Unicode, line breaks, BOM, CRLF and long SRT timestamps", () => {
    const srt = toSrt(cues);
    expect(srt).toContain("00:59:59,999 --> 01:00:01,123");
    expect(parseSrt("\uFEFF" + srt.replaceAll("\n", "\r\n"))).toEqual(cues);
  });
  it.each([
    "1\n00:00:03,000 --> 00:00:01,000\nReverse",
    "00:60:03,000 --> 01:01:04,000\nNot real",
    "00:00:01,000 --> 00:00:02,000",
    "00:00:01,000 --> 00:00:03,000\nOne\n\n00:00:02,000 --> 00:00:04,000\nTwo",
  ])("rejects a broken track before changing an edit", (data) => expect(() => parseSrt(data)).toThrow());
  it("draws only inside half-open cue boundaries, skipping gaps", () => {
    const frame = (time: number) => atTime(doc, time).layers[0];
    expect(frame(0).enabled).toBe(false);
    expect(frame(0.125).text).toBe(cues[0].text);
    expect(frame(1.5).enabled).toBe(false);
    expect(frame(1.99).enabled).toBe(false);
    expect(frame(2).text).toBe(cues[1].text);
    expect(frame(3.25).enabled).toBe(false);
    expect(doc.layers[0].text).toBe("Here.");
    expect(trackEnd(doc)).toBe(cues[2].end);
  });
  it("keeps on-photo edits when switching cues and printing frames", () => {
    const edit = { ...caption, text: "Changed" };
    const updated = readCues(edit);
    expect(atTime({ ...doc, layers: [edit] }, 2.5).layers[0].text).toBe("Changed");
    expect(setCues(updated, 0).cues?.[1].text).toBe("Changed");
    expect(cues[1].text).toBe("Here.");
    expect({ ...edit, ...setCues([], 0) }.text).toBe("Changed");
  });
  it("leaves hidden and static layers alone", () => {
    const hidden = { ...caption, enabled: false };
    const still = DEFAULT_TITLES.layers[0];
    const noTrack = { ...doc, layers: [hidden, still] };
    expect(trackEnd(noTrack)).toBe(0);
    expect(atTime(noTrack, 2).layers).toEqual([hidden, still]);
  });
});
