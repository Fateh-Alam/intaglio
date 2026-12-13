import { isDesktopApp, playAlignmentFeedback } from "../lib/platform";
import { readPreference, writePreference } from "./storage";

export type ControlSound = "key" | "rocker" | "tick";
export type FeedbackOptions = { sound: boolean; haptics: boolean };
const storageKey = "silvergrain:control-feedback:1";

export function loadFeedback(): FeedbackOptions {
  return readPreference(storageKey, { sound: false, haptics: true }, (v): v is FeedbackOptions =>
    !!v && typeof v === "object" && "sound" in v && "haptics" in v &&
    typeof v.sound === "boolean" && typeof v.haptics === "boolean");
}

// Only re-arm after leaving a 3px band. This tracks motion, never changes the value.
export function createDetent(start: number, neutral: number, margin: number) {
  let side = Math.sign(start - neutral);
  return (value: number) => {
    const offset = value - neutral;
    const crossed = side !== 0 && offset * side <= 0;
    if (crossed) side = 0;
    if (Math.abs(offset) >= margin && offset !== 0) side = Math.sign(offset);
    return crossed;
  };
}

// A short, damped contact and a lower resonance. Generate once per audio context.
function contact(context: AudioContext, kind: ControlSound) {
  const [duration, frequency, level] = {
    tick: [0.016, 1280, 0.038],
    key: [0.038, 430, 0.055],
    rocker: [0.055, 720, 0.063],
  }[kind];
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 79;
  for (let n = 0; n < samples.length; n++) {
    const time = n / context.sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    const strike = (t: number) => {
      if (t < 0) return 0;
      const phase = 2 * Math.PI * frequency * t;
      return Math.min(t * 6000, 1) * (noise * Math.exp(-t * 850) +
        (Math.sin(phase) + 0.44 * Math.sin(phase * 2.38)) * Math.exp(-7 * t / duration));
    };
    samples[n] = level * (strike(time) + (kind === "rocker" ? 0.55 * strike(time - 0.013) : 0));
  }
  return buffer;
}

/** Scoped to one mounted editor. No audio resources until an opted-in gesture. */
export class ControlFeedback {
  options = loadFeedback();
  private audio?: AudioContext;
  private buffers = new Map<ControlSound, AudioBuffer>();
  private lastTick = -Infinity;

  setOptions(next: FeedbackOptions) {
    this.options = next;
    writePreference(storageKey, next);
    if (!next.sound) this.dispose();
  }

  prepare() {
    if (!this.options.sound || typeof AudioContext === "undefined") return;
    try {
      this.audio ??= new AudioContext({ latencyHint: "interactive" });
      if (this.audio.state === "suspended") void this.audio.resume().catch(() => {});
    } catch {
      // Audio can be blocked even when the API exists.
    }
  }

  play(kind: ControlSound) {
    if (kind === "tick") {
      const now = performance.now();
      if (now - this.lastTick < 90) return;
      this.lastTick = now;
      if (this.options.haptics && isDesktopApp()) void playAlignmentFeedback();
    }
    if (!this.options.sound) return;
    this.prepare();
    const context = this.audio;
    if (!context || context.state === "closed") return;
    try {
      const buffer = this.buffers.get(kind) ?? contact(context, kind);
      this.buffers.set(kind, buffer);
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
    } catch {
      // Feedback is optional. Never interrupt an adjustment.
    }
  }

  dispose() {
    const audio = this.audio;
    this.audio = undefined;
    this.buffers.clear();
    if (audio && audio.state !== "closed") void audio.close().catch(() => {});
  }
}
