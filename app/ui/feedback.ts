import { isDesktopApp, onFileSaved, playAlignmentFeedback } from "../lib/platform";
import { isArchiveFilename, isRecipeFilename } from "../lib/brand";
import { readPreference, writePreference } from "./storage";

export type ControlSound = "key" | "rocker" | "tick";
type Signature = "load" | "develop" | "save" | "export";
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

const durations = { load: 0.16, develop: 0.24, save: 0.13, export: 0.29 };

// Each note is a damped resonator with a short attack. The shutter also has
// a little brushed noise and a pair of much quieter film advance clicks.
function writeSignature(samples: Float32Array, rate: number, kind: Signature) {
  function note(start: number, hz: number, level: number, decay: number, attack = 0.002, grit = 0) {
    let seed = 73;
    const offset = Math.round(start * rate);
    for (let i = offset; i < samples.length; i++) {
      const t = (i - offset) / rate;
      const envelope = Math.min(1, t / attack) * Math.exp(-t / decay);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const noise = (seed / 2147483648 - 1) * grit * Math.exp(-t * 210);
      samples[i] += level * envelope * (Math.sin(2 * Math.PI * hz * t) + noise);
    }
  }
  switch (kind) {
    case "load":
      note(0, 810, 0.034, 0.009, 0.001, 1.6);
      note(0.026, 243, 0.067, 0.017, 0.001, 0.8);
      note(0.064, 1040, 0.018, 0.006, 0.001, 0.9);
      note(0.083, 885, 0.014, 0.006, 0.001, 0.9);
      break;
    case "develop":
      note(0, 392, 0.045, 0.05, 0.018);
      note(0.023, 588, 0.035, 0.041, 0.029);
      note(0.047, 784, 0.019, 0.034, 0.032);
      break;
    case "save":
      note(0, 880, 0.029, 0.011, 0.001, 0.7);
      note(0.033, 440, 0.055, 0.017, 0.002, 0.35);
      break;
    case "export":
      note(0, 523.25, 0.043, 0.043, 0.006);
      note(0.071, 784, 0.04, 0.042, 0.006);
      note(0.071, 1046.5, 0.015, 0.033, 0.009);
      break;
  }
  // Taper the tail to zero, including at uncommon hardware sample rates.
  const fade = Math.ceil(0.008 * rate);
  for (let i = 0; i < fade; i++) samples[samples.length - 1 - i] *= i / fade;
}

function signature(context: AudioContext, kind: Signature) {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(rate * durations[kind]), rate);
  writeSignature(buffer.getChannelData(0), rate, kind);
  return buffer;
}

// Draw the same cue at a lower sample rate without opening an AudioContext.
export function signaturePeaks(kind: Signature) {
  const rate = 12000;
  const samples = new Float32Array(Math.ceil(rate * durations[kind]));
  writeSignature(samples, rate, kind);
  const peaks = new Array<number>(24).fill(0);
  for (let i = 0; i < samples.length; i++) {
    const bar = Math.floor(i * peaks.length / samples.length);
    peaks[bar] = Math.max(peaks[bar], Math.abs(samples[i]));
  }
  const max = Math.max(...peaks) || 1;
  return peaks.map(value => Math.sqrt(value / max));
}

// The editor controller outlives interface switches. Resolve the current
// Glitch instance at completion, even when a save started on another surface.
let activeEditor: ControlFeedback | undefined;
export function playEditorSound(kind: Signature) {
  activeEditor?.play(kind);
}

export function bindEditorFeedback(feedback: ControlFeedback) {
  activeEditor = feedback;
  const stop = onFileSaved(name => {
    if (isArchiveFilename(name) || isRecipeFilename(name)) feedback.play("save");
    else if (/\.(?:jpe?g|png|webp|mp4|webm|avif|heic|tiff?)$/i.test(name)) feedback.play("export");
  });
  return () => {
    stop();
    if (activeEditor === feedback) activeEditor = undefined;
    feedback.dispose();
  };
}

/** Scoped to one mounted editor. No audio resources until an opted-in gesture. */
export class ControlFeedback {
  options = loadFeedback();
  private audio?: AudioContext;
  private buffers = new Map<ControlSound | Signature, AudioBuffer>();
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

  play(kind: ControlSound | Signature) {
    const cue = kind !== "key" && kind !== "tick" && kind !== "rocker";
    if (cue && (this !== activeEditor || typeof document === "undefined" || document.visibilityState !== "visible")) return;
    if (kind === "tick") {
      const now = performance.now();
      if (now - this.lastTick < 90) return;
      this.lastTick = now;
      if (this.options.haptics && isDesktopApp()) void playAlignmentFeedback();
    }
    this.playBuffer(kind);
  }

  // A deliberate press in Settings can audition Glitch from either interface.
  // Automatic notifications still require the active Glitch editor above.
  previewSignature(kind: Signature) {
    if (typeof document !== "undefined" && document.visibilityState === "visible") this.playBuffer(kind);
  }

  private playBuffer(kind: ControlSound | Signature) {
    if (!this.options.sound) return;
    this.prepare();
    const context = this.audio;
    if (!context || context.state === "closed") return;
    try {
      const buffer = this.buffers.get(kind) ?? (kind === "key" || kind === "rocker" || kind === "tick"
        ? contact(context, kind) : signature(context, kind));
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
