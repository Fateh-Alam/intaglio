import { afterEach, expect, test, vi } from "vitest";
import * as platform from "../../app/lib/platform";
import { bindEditorFeedback, ControlFeedback, createDetent, playEditorSound } from "../../app/ui/feedback";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

afterEach(() => {
  invoke.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a neutral crossing produces one tick despite jitter, and re-arms outside the band", () => {
  const tick = createDetent(0, 0, 0.1);
  expect([0.02, -0.02, 0.3, 0.1, 0, -0.02, 0.02, -0.3, 0.3].map(tick))
    .toEqual([false, false, false, false, true, false, false, false, true]);
  expect(createDetent(0.4, 0.5, 0.03)(0.6)).toBe(true);
});

test("only desktop detents dispatch haptics, independently of sound", () => {
  const desktop = vi.spyOn(platform, "isDesktopApp").mockReturnValue(false);
  const haptic = vi.spyOn(platform, "playAlignmentFeedback").mockResolvedValue(undefined);
  const now = vi.spyOn(performance, "now").mockReturnValue(0);
  const feedback = new ControlFeedback();
  feedback.play("tick");
  desktop.mockReturnValue(true);
  now.mockReturnValue(100);
  feedback.play("key");
  feedback.play("rocker");
  expect(haptic).not.toHaveBeenCalled();
  feedback.play("tick");
  feedback.play("tick");
  expect(haptic).toHaveBeenCalledOnce();
  feedback.setOptions({ sound: false, haptics: false });
  now.mockReturnValue(200);
  feedback.play("tick");
  expect(haptic).toHaveBeenCalledOnce();
});

test("a blocked audio or storage API cannot block editing", () => {
  vi.stubGlobal("window", { get localStorage() { throw new Error("private"); } });
  const feedback = new ControlFeedback();
  expect(feedback.options).toEqual({ sound: false, haptics: true });
  class BlockedAudio { constructor() { throw new Error("blocked"); } }
  vi.stubGlobal("AudioContext", BlockedAudio);
  feedback.setOptions({ sound: true, haptics: false });
  expect(() => feedback.play("tick")).not.toThrow();
  expect(() => feedback.play("key")).not.toThrow();
});

function captureAudio() {
  const played: Float32Array[] = [];
  const close = vi.fn().mockResolvedValue(undefined);
  const context = vi.fn();
  class TestAudio {
    constructor() { context(); }
    sampleRate = 48000;
    close = close;
    createBuffer(_: number, length: number) {
      const samples = new Float32Array(length);
      return { getChannelData: () => samples };
    }
    createBufferSource() {
      return {
        buffer: null as null | { getChannelData: () => Float32Array },
        connect() {},
        start() { played.push(this.buffer!.getChannelData()); },
      };
    }
  }
  vi.stubGlobal("AudioContext", TestAudio);
  return { played, close, context };
}

test("sound is lazy, the three contacts differ, and repeated detents are throttled", () => {
  const { played, close, context } = captureAudio();
  const now = vi.spyOn(performance, "now").mockReturnValue(100);
  const feedback = new ControlFeedback();
  feedback.play("key");
  expect(context).not.toHaveBeenCalled();
  feedback.setOptions({ sound: true, haptics: false });
  feedback.play("key");
  feedback.play("rocker");
  feedback.play("tick");
  feedback.play("tick");
  expect(played).toHaveLength(3);
  expect(new Set(played.map(buffer => buffer.length)).size).toBe(3);
  expect(played.every(buffer => Math.max(...buffer) > 0 && Math.max(...buffer) < 0.2)).toBe(true);
  now.mockReturnValue(203);
  feedback.play("tick");
  expect(played[3]).toBe(played[2]);
  feedback.setOptions({ sound: false, haptics: false });
  expect(close).toHaveBeenCalledOnce();
});

test("four quiet signatures require visible, opted-in Glitch and release their buffers on exit", () => {
  const { played, close, context } = captureAudio();
  const visibility = { visibilityState: "visible" };
  vi.stubGlobal("document", visibility);
  const feedback = new ControlFeedback();
  const stop = bindEditorFeedback(feedback);
  try {
    playEditorSound("load");
    expect(context).not.toHaveBeenCalled();
    feedback.setOptions({ sound: true, haptics: true });
    visibility.visibilityState = "hidden";
    playEditorSound("save");
    expect(context).not.toHaveBeenCalled();
    visibility.visibilityState = "visible";
    for (const kind of ["load", "develop", "save", "export"] as const) playEditorSound(kind);
    expect(context).toHaveBeenCalledOnce();
    expect(new Set(played.map(samples => samples.length)).size).toBe(4);
    for (const samples of played) {
      const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
      expect(peak).toBeGreaterThan(0.01);
      expect(peak).toBeLessThan(0.1);
      expect(samples.length / 48000).toBeLessThan(0.3);
      expect(Math.abs(samples[samples.length - 1])).toBe(0);
    }
    playEditorSound("develop");
    expect(played[4]).toBe(played[1]);
  } finally { stop(); }
  playEditorSound("save");
  feedback.play("export");
  expect(played).toHaveLength(5);
  expect(close).toHaveBeenCalledOnce();
});

test("desktop cues follow confirmed project, recipe, photo and video saves only", async () => {
  const { played } = captureAudio();
  vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  vi.stubGlobal("document", { visibilityState: "visible" });
  const feedback = new ControlFeedback();
  feedback.setOptions({ sound: true, haptics: true });
  const stop = bindEditorFeedback(feedback);
  const file = new Blob(["bytes"]);
  try {
    invoke.mockResolvedValueOnce(false).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("Disk full"));
    expect(await platform.saveFile(file, "cancelled.silvergrain")).toBe(false);
    expect(await platform.saveVideoFile(file, "cancelled.mp4")).toBeNull();
    await expect(platform.saveFile(file, "failed.png")).rejects.toThrow("Disk full");
    invoke.mockResolvedValue(true);
    await platform.saveFile(file, "grade.cube");
    expect(played).toHaveLength(0);
    await platform.saveFile(file, "photo.silvergrain");
    await platform.saveFile(file, "look.slvr");
    await platform.saveFile(file, "print.JPEG");
    invoke.mockResolvedValueOnce("clip (2).mp4");
    await platform.saveVideoFile(file, "clip.mp4");
    expect(played).toHaveLength(4);
    expect(played[0]).toBe(played[1]);
    expect(played[2]).toBe(played[3]);
    expect(played[0]).not.toBe(played[2]);
    expect(invoke.mock.calls.some(([command]) => command === "control_detent")).toBe(false);
    feedback.setOptions({ sound: false, haptics: true });
    await platform.saveFile(file, "quiet.png");
    expect(played).toHaveLength(4);
  } finally { stop(); }
});

test("mobile save cancellation stays quiet and video download only plays once", async () => {
  const { played } = captureAudio();
  const mobile = Object.assign(new EventTarget(), { matchMedia: () => ({ matches: true }) });
  vi.stubGlobal("window", mobile);
  vi.stubGlobal("document", { visibilityState: "visible" });
  let confirm = false;
  mobile.addEventListener("etch:file-ready", event => {
    event.preventDefault();
    (event as CustomEvent<{ finish: (saved: boolean) => void }>).detail.finish(confirm);
  });
  const feedback = new ControlFeedback();
  feedback.setOptions({ sound: true, haptics: false });
  const stop = bindEditorFeedback(feedback);
  try {
    const blob = new Blob(["movie"]);
    expect(await platform.saveVideoFile(blob, "clip.mp4")).toBeNull();
    expect(played).toHaveLength(0);
    confirm = true;
    expect(await platform.saveVideoFile(blob, "clip.mp4")).toBe("clip.mp4");
    expect(played).toHaveLength(1);
  } finally { stop(); }
});
