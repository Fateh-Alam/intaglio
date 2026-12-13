import { PLAYBACK_RATE } from "./tempo";

// Durations in beats. The close pair repeats the spring shutter's double stroke.
export const shutterRhythm = [0, 0.75, 1, 2.5] as const;
export const stampImpact = 0.032 + shutterRhythm[3] * 30 / (96 * PLAYBACK_RATE);

type Cue = "open" | "light" | "colour" | "style" | "personality" | "deadass" | "finish" | "tick" | "back";

// D(add9) → Gmaj9 → D6/9. Keep the open fifth in the melody so a skip,
// return or change of face can land anywhere in the phrase.
const scenes = {
  open:   { chord: [38, 45, 54, 64], line: [62, 69, 76, 66] },
  light:  { chord: [38, 45, 54, 64], line: [69, 66, 64, 62] },
  colour: { chord: [43, 50, 59, 66], line: [71, 78, 76, 69] },
  style:  { chord: [38, 45, 54, 59], line: [62, 69, 76, 78] },
} as const;

const hz = (key: number) => 440 * 2 ** ((key - 69) / 12);

function makeNoise(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

function perform(context: AudioContext, bus: GainNode, noise: AudioBuffer, cue: Cue) {
  const start = context.currentTime + 0.008;
  const sources: AudioScheduledSourceNode[] = [];

  function voice(source: AudioScheduledSourceNode, signal: AudioNode, at: number, attack: number,
    length: number, gain: number, pan: number, endPan = pan) {
    const envelope = context.createGain();
    const position = context.createStereoPanner();
    const end = start + at + length;
    position.pan.setValueAtTime(pan, start + at);
    position.pan.linearRampToValueAtTime(endPan, end);
    envelope.gain.setValueAtTime(0, start + at);
    envelope.gain.linearRampToValueAtTime(gain, start + at + attack);
    envelope.gain.exponentialRampToValueAtTime(gain * 0.001, end);
    signal.connect(envelope).connect(position).connect(bus);
    source.start(start + at);
    source.stop(end);
    sources.push(source);
  }

  function tone(at: number, frequency: number, gain: number, pan: number, attack: number, length: number) {
    const oscillator = context.createOscillator();
    oscillator.frequency.value = frequency;
    voice(oscillator, oscillator, at, attack, length, gain, pan);
  }

  function air(at: number, from: number, to: number, gain: number, direction: number, attack: number, length: number) {
    const source = context.createBufferSource();
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, start + at);
    filter.frequency.exponentialRampToValueAtTime(to, start + at + length);
    source.connect(filter);
    voice(source, filter, at, attack, length, gain, -direction, direction);
  }

  // A metal contact, the spring behind it and a short ring from the barrel.
  function snap(at: number, frequency: number, gain: number, side: number) {
    air(at, 5600, 980, gain * 1.3, side, 0.001, 0.035);
    tone(at, frequency * 2.7, gain * 0.44, side, 0.001, 0.025);
    tone(at + 0.004, frequency, gain, side, 0.002, 0.058);
    tone(at + 0.009, frequency * 0.29, gain * 0.8, side, 0.003, 0.105);
  }

  // Slightly stretched upper partials disappear before the fundamental.
  function pluck(at: number, key: number, pan: number, gain = 0.067) {
    const pitch = hz(key);
    tone(at, pitch, gain, pan, 0.009, 3.3);
    tone(at, pitch * 2.003, gain * 0.28, pan, 0.005, 1.42);
    tone(at, pitch * 4.14, gain * 0.092, -pan, 0.002, 0.52);
    tone(at + 0.32, pitch, gain * 0.14, -pan, 0.065, 2.1);
  }

  if (cue === "style") {
    // The opening figure returns in double time as the photograph lands.
    // A few light paper flecks scatter away from its last note.
    const beat = 30 / (96 * PLAYBACK_RATE);
    const landing = stampImpact;
    snap(landing, 272, 0.068, 0.26);
    snap(0, 390, 0.065, 0.16);
    scenes.style.line.forEach((key, i) => {
      const at = 0.032 + shutterRhythm[i] * beat;
      const pan = [-0.31, -0.11, 0.19, 0.35][i];
      pluck(at, key, pan, i === 3 ? 0.078 : 0.062);
      tone(at, hz(key - 12), 0.038, -pan, 0.008, 0.43);
    });
    scenes.style.chord.forEach((key, i) => tone(0.015 * i, hz(key), 0.059, 0.12 * (i - 1), 0.16, 3.25));
    air(landing - 0.24, 360, 3400, 0.047, 0.54, 0.25, 0.48);
    [0.02, 0.09, 0.142, 0.21, 0.34].forEach((at, i) => {
      air(landing + at, 5400 - i * 410, 1590, 0.044 - i * 0.006, i % 2 ? 0.52 : -0.66, 0.003, 0.094);
    });
  } else if (cue === "tick") {
    snap(0, 875, 0.024, 0);
  } else if (cue === "personality" || cue === "deadass" || cue === "open") {
    const side = cue === "deadass" ? -1 : 1;
    snap(0, 710, 0.076, -0.24 * side);
    snap(cue === "open" ? 0.112 : 0.21, 438, 0.102, 0.24 * side);
    air(0, 360, 2400, 0.085, 0.75 * side, 0.17, 0.8);
    if (cue === "personality") {
      pluck(0.235, 69, -0.17);
      pluck(0.386, 76, 0.2, 0.048);
    } else if (cue === "deadass") {
      pluck(0.235, 62, 0);
    }
  } else if (cue === "finish") {
    snap(0, 415, 0.064, 0);
    pluck(0.018, 50, 0, 0.105);
    pluck(0.084, 66, 0.2);
  } else {
    air(0, 2200, 280, 0.066, cue === "back" ? -0.74 : 0.74, 0.12, 0.76);
    if (cue === "back") pluck(0.06, 57, -0.16, 0.045);
  }

  if (cue === "open" || cue === "light" || cue === "colour") {
    const { chord, line } = scenes[cue];
    // Staggered entrances and a detuned reflection let the chord bloom and
    // recede on its own while someone takes time to explore the photograph.
    chord.forEach((key, i) => {
      const pitch = hz(key);
      const pan = [0, -0.28, 0.34, -0.45][i];
      const level = [0.097, 0.062, 0.048, 0.028][i];
      tone(i * 0.24, pitch, level, pan, 0.77 + i * 0.39, 12);
      tone(i * 0.24, pitch * 2.006, level * 0.34, -pan, 1.45 + i * 0.48, 10);
    });
    line.forEach((key, i) => {
      const at = cue === "open" ? 0.19 + shutterRhythm[i] * 60 / 96 : [0.19, 0.72, 1.86, 3.46][i];
      pluck(at / PLAYBACK_RATE, key, i % 2 ? 0.39 : -0.32);
    });
    air(1.36, 360, 1250, 0.031, -0.65, 0.46, 0.96);
  }

  return () => {
    const end = context.currentTime + 0.25;
    bus.gain.setValueAtTime(1, context.currentTime);
    bus.gain.linearRampToValueAtTime(0, end);
    for (const source of sources) source.stop(end);
  };
}

/** One instance per opening. Call play from a gesture and dispose on mute or exit. */
export class OpeningScore {
  private audio?: AudioContext;
  private output?: GainNode;
  private noise?: AudioBuffer;
  private fade?: () => void;
  private lastTick = -Infinity;

  play(cue: Cue): void {
    if (typeof AudioContext === "undefined") return;
    try {
      const audio = this.audio ??= new AudioContext({ latencyHint: "interactive" });
      if (audio.state !== "running") {
        void audio.resume().catch(() => {
          if (this.audio === audio) this.dispose();
        });
      }
      if (!this.output) {
        this.output = audio.createGain();
        this.output.gain.value = 0.72;
        this.output.connect(audio.destination);
      }
      if (cue === "tick") {
        if (audio.currentTime - this.lastTick < 0.075) return;
        this.lastTick = audio.currentTime;
      }
      const bus = audio.createGain();
      bus.connect(this.output);
      const fade = perform(audio, bus, this.noise ??= makeNoise(audio), cue);
      if (cue !== "tick" && cue !== "personality" && cue !== "deadass") {
        this.fade?.();
        this.fade = fade;
      }
    } catch {
      // A denied audio device must never block navigation.
      this.dispose();
    }
  }

  dispose(): void {
    const audio = this.audio;
    const output = this.output;
    this.audio = undefined;
    this.output = undefined;
    this.noise = undefined;
    this.fade = undefined;
    this.lastTick = -Infinity;
    if (!audio || audio.state === "closed") return;
    const close = () => { void audio.close().catch(() => {}); };
    if (audio.state === "running" && output) {
      output.gain.setValueAtTime(output.gain.value, audio.currentTime);
      output.gain.linearRampToValueAtTime(0, audio.currentTime + 0.035);
      setTimeout(close, 50);
    } else {
      close();
    }
  }
}
