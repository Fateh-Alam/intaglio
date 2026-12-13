import { afterEach, expect, test, vi } from "vitest";
import * as platform from "../../app/lib/platform";
import { ControlFeedback, createDetent } from "../../app/ui/feedback";

afterEach(() => {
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

test("sound is lazy, the three contacts differ, and repeated detents are throttled", () => {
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
