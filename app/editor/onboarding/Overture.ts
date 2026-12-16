import { reels } from "./program";
import { shutterRhythm } from "./score";
import { PLAYBACK_RATE, TITLE_SECONDS } from "./tempo";

const shots = reels.flatMap(reel => reel.shots.map(shot => ({ id: shot.id, reel: reel.id })));

// Two bars at 96 BPM on the film clock. The lead answers the iris's D–A–E–F♯.
// The lower line moves independently and occasionally takes over the tune.
const harmony = {
  D: [38, 45, 54, 64], Bm: [35, 47, 54, 62], G: [43, 50, 59, 66],
  A: [45, 52, 57, 61], Asus: [45, 52, 62, 67], Em: [40, 47, 55, 62],
  Fsm: [42, 49, 57, 64], DoverF: [42, 50, 57, 64], C: [36, 48, 55, 64],
  Gm: [43, 50, 58, 62], Dpedal: [38, 50, 57, 62], AoverC: [37, 45, 57, 64],
};

type Phrase = [keyof typeof harmony, number[], number[], number];
const phrases: Phrase[] = [
  // Leave the first strike and high notes to OpeningScore.
  ["Dpedal", [], [], 0.28],
  ["D", [69, 64], [50, 54], 0.56],
  ["G", [71, 74, 78, 76], [55, 54], 0.78],
  ["DoverF", [69, 66, 64], [57, 62, 61], 0.73],
  ["Em", [67, 71, 76], [59, 55], 0.74],
  ["Bm", [78, 76, 74, 69], [54, 57, 59], 0.81],
  ["G", [71, 69, 67], [62, 59], 0.76],
  ["Asus", [64, 69], [55, 52, 57], 0.59],

  // A moving bass under a higher, syncopated variation.
  ["D", [66, 69, 76, 74, 69], [50, 54], 0.84],
  ["AoverC", [73, 71, 69, 64], [57, 59, 61], 0.82],
  ["Bm", [66, 71, 74, 78], [62, 59], 0.87],
  ["Fsm", [76, 73, 69], [54, 52], 0.75],
  ["G", [74, 78, 81, 79, 78], [59, 55, 54], 0.92],
  ["DoverF", [76, 74, 69, 66], [57, 61, 62], 0.82],
  ["Em", [67, 71, 74, 76], [55, 54, 52], 0.86],
  ["A", [73, 69, 64], [57, 61], 0.72],

  // A borrowed minor subdominant leads into a quieter middle eight.
  ["Gm", [70, 69, 67], [55, 58, 62], 0.71],
  ["Dpedal", [69], [62, 57, 54], 0.56],
  ["C", [67, 64], [52, 55, 59], 0.66],
  ["G", [], [62, 59, 57, 55], 0.6],
  ["Em", [71, 67, 64], [55, 59, 62], 0.71],
  ["Fsm", [69, 73, 76], [61, 57, 54], 0.7],
  ["G", [78, 74, 71, 69], [55, 59], 0.78],
  ["Asus", [67, 69, 74, 76], [62, 57, 52], 0.83],

  // The short notes gather speed. Leave space at each cadence.
  ["Bm", [71, 74, 78, 81, 78], [54, 59, 62], 0.92],
  ["DoverF", [76, 74, 69, 66], [62, 57, 54], 0.89],
  ["G", [67, 71, 74, 78, 76], [55, 54, 50], 0.97],
  ["A", [73, 76, 81], [52, 57, 61], 0.91],
  ["D", [74, 81, 76, 78, 74], [62, 57, 54], 1],
  ["Bm", [71, 69, 66, 62], [54, 57, 59], 0.86],
  ["G", [67, 74, 71], [62, 59, 55], 0.82],
  ["Asus", [69, 76, 74], [52, 57], 0.72],

  // The stock, negative and project diverge, then resolve in the same key.
  ["Em", [64, 71, 76], [52, 59, 55], 0.68],
  ["G", [74, 69, 67], [55, 50], 0.7],
  ["DoverF", [66, 69, 76], [54, 57], 0.79],
  ["A", [73, 71], [57, 61, 64], 0.75],
  ["Bm", [66, 71, 78, 76], [59, 62], 0.8],
  ["Fsm", [73, 76, 69], [54, 61], 0.65],
  ["G", [71, 74, 79, 78], [55, 59, 62], 0.78],
  ["Em", [76, 71, 67], [52, 55], 0.72],
  ["Asus", [69, 74, 76], [57, 52], 0.63],

  // Reprise in half time.
  ["D", [62, 69, 76, 66], [54, 50], 0.82],
  ["Em", [67, 71], [52, 55, 59], 0.71],
  ["G", [74, 69, 71], [62, 59, 55], 0.75],
  ["DoverF", [69, 64, 62], [54, 57], 0.69],
  ["Gm", [67, 70, 74], [58, 55], 0.63],
  ["Dpedal", [69, 66], [57, 54, 50], 0.61],
  ["Asus", [64, 69], [52, 57], 0.56],
  ["D", [62], [54], 0.5],
];

type Note = {
  at: number;
  pitch: number;
  level: number;
  pan: number;
  attack: number;
  hold: number;
  tail: number;
  noise?: { to: number; endPan: number };
  // Strike an elastic surface slightly sharp, then settle at concert pitch.
  bend?: number;
  slide?: { to: number; timbre: OscillatorType };
};

// Short contacts, friction and resonances share the score's clock. Drawing
// cues across the edit points lets each camera move lead into the next one.
function physicalCues(notes: Note[], shot: string, start: number, root: number) {
  function ring(offset: number, pitch: number, level: number, pan: number, attack: number, tail: number) {
    notes.push({ at: start + offset, pitch, level, pan, attack, hold: 0, tail });
  }
  function friction(offset: number, from: number, to: number, level: number, pan: number, endPan: number,
    attack: number, tail: number, hold = 0) {
    notes.push({ at: start + offset, pitch: from, level, pan, attack, hold, tail, noise: { to, endPan } });
  }
  function contact(at: number, pitch: number, pan: number, level: number) {
    // The click, the shell and the soft stop all die at different rates.
    friction(at, 4800, 870, level * 1.6, pan, pan, 0.001, 0.043);
    ring(at + 0.002, pitch * 2.64, level * 0.32, pan, 0.002, 0.053);
    ring(at + 0.004, pitch, level, pan, 0.003, 0.122);
    ring(at + 0.009, pitch * 0.35, level * 0.8, pan, 0.007, 0.19);
  }
  function paper(at: number, side: number) {
    friction(at, 510, 3150, 0.048, -0.52 * side, 0.55 * side, 0.17, 0.55);
    friction(at + 0.135, 3950, 1150, 0.043, -0.16 * side, 0.41 * side, 0.082, 0.37);
    friction(at + 0.228, 1320, 390, 0.083, 0.22 * side, 0.3 * side, 0.012, 0.21);
    ring(at + 0.231, 92, 0.036, 0.19 * side, 0.008, 0.22);
  }
  // The release, two quick catches and a wide landing repeat in a new
  // material each time. In the mixer, each catch orbits the stereo field.
  function mallet(at: number, key: number, pan: number, gain: number) {
    const pitch = 440 * 2 ** ((key - 69) / 12);
    notes.push({ at: start + at, pitch, level: gain, pan, attack: 0.005, hold: 0, tail: 0.55, bend: 1.07 });
    ring(at, pitch * 3.98, gain * 0.15, pan, 0.002, 0.08);
    ring(at + 0.011, pitch * 0.5, gain * 0.46, -pan * 0.35, 0.008, 0.33);
  }
  if (shot === "mixer" || shot === "grade") {
    const sign = shot === "mixer" ? 1 : -1;
    const keys = shot === "mixer" ? [62, 69, 76, 66] : [73, 69, 64, 61];
    shutterRhythm.forEach((beat, i) => {
      mallet(beat * 60 / 96, keys[i], sign * [-0.72, -0.22, 0.37, 0.69][i], [0.067, 0.042, 0.061, 0.072][i]);
    });
  }
  switch (shot) {
    case "raw":
      [0.37,1.19,2.51,3.72].forEach((at,i) => contact(at, 390+i*83, -.5+i/3, .021));
      break;
    case "geometry":
      contact(3.91, 534, 0, .031);
      mallet(4.14, 74, .05, .04);
      break;
    case "layout":
      friction(1.31, 480, 1800, .036, -.42, .42, .34, 1.2);
      [2.5,3.7].forEach((at,i)=>contact(at, i?320:450, i?.25:-.25, .033));
      break;
    case "watermark":
      contact(2.53, 265, .34, .047);
      paper(2.62, 1);
      break;
    case "workspace":
      friction(-0.4, 248, 1480, 0.08, -0.43, 0.42, 0.56, 1.18);
      contact(0.47, 436, 0.36, 0.032);
      break;
    case "split":
      friction(0.53, 410, 2260, 0.049, -0.89, 0.84, 1.51, 1.8, 0.57);
      break;
    case "develop":
      [0.54, 1.33, 1.91, 2.41, 2.96, 3.74].forEach((at, i) =>
        contact(at, 470 + 14 * i, -0.43 + i * 0.17, i === 3 ? 0.046 : 0.024));
      break;
    case "mixer":
    case "lut":
      // A glass edge catches the light. Slight detuning moves the beating
      // pattern between left and right over a sustained fifth.
      [6, 8, 12, 16].forEach((ratio, i) => {
        const pitch = root * ratio;
        const side = (i % 2 ? -1 : 1) * 0.61;
        ring(-0.64 + i * 0.45, pitch, 0.014, side, 1.6, 4.6);
        ring(-0.43 + i * 0.45, pitch + 1.31, 0.01, -side, 1.45, 4.46);
      });
      friction(-0.72, 610, 3900, 0.028, -0.42, 0.75, 1.44, 2.25);
      break;
    case "depth":
      ring(-0.38, root / 2, 0.054, 0, 1.43, 3.45);
      friction(0.2, 1640, 173, 0.061, 0.58, -0.6, 1.6, 1.63);
      break;
    case "brush":
      // The stroke crosses the paintwork and lifts, then the eraser
      // doubles back. Unequal overlaps follow the changing pressure.
      [850, 1750, 2470, 1970, 980, 1550, 890].forEach((pitch, i) => {
        const side = -0.63 + 0.17 * i;
        friction(0.23 + 0.48 * i, pitch, pitch * 1.74, 0.05, side, side + 0.23, 0.28, 0.61, 0.105);
      });
      friction(3.77, 1540, 526, 0.074, 0.56, -0.15, 0.13, 0.69);
      break;
    case "halo":
      friction(-1, 230, 1380, 0.065, -0.3, 0.67, 2.4, 4.1);
      ring(0.19, root * 4, 0.021, -0.39, 2.54, 4.2);
      break;
    case "film":
      // Pull the leader up to speed, then catch the two stock changes.
      [0, 0.23, 0.4, 0.52, 0.61, 0.68, 0.75, 0.82].forEach((at, i) =>
        contact(-0.77 + at, 239 + i * 12, -0.51 + i * 0.1, 0.018 + 0.004 * Math.sin(i)));
      friction(-1.16, 350, 1740, 0.056, -0.58, 0.57, 0.87, 1.02);
      paper(5 / 3 - 0.23, 1);
      paper(10 / 3 - 0.23, -1);
      break;
    case "grunge":
      friction(0.78, 910, 4200, 0.028, -0.64, 0.57, 2.37, 1.5);
      break;
    case "fx:dither":
      // Tiny staccato dots, alternating like the ordered dither pattern.
      shutterRhythm.forEach((beat, i) => {
        const at = 2.5 + beat * 60 / 96;
        mallet(at, [69, 76, 74, 69][i], i % 2 ? -0.55 : 0.51, 0.045);
        contact(at + 0.12, 630, i % 2 ? 0.36 : -0.37, 0.012);
      });
      break;
    case "fx:risograph":
      [0, 1.25, 2.5].forEach((at, i) => {
        paper(at, i % 2 ? 1 : -1);
        contact(at + 0.23, 251, 0, 0.032);
        mallet(at + 0.23, [52, 59, 64][i], (i - 1) * 0.52, 0.072);
        contact(at + 0.316, 456, 0.15, 0.017);
      });
      break;
    case "exposure":
      friction(-0.63, 3700, 690, 0.031, 0.66, -0.49, 0.7, 2.32);
      friction(0.44, 370, 2330, 0.032, -0.62, 0.6, 1.48, 1.73);
      break;
    case "portable":
    case "archive":
      paper(0.12, shot === "portable" ? 1 : -1);
      paper(0.43, shot === "portable" ? -1 : 1);
      if (shot === "archive") contact(4.46, 319, -0.11, 0.04);
      break;
    case "proofs":
      shutterRhythm.forEach((beat, i) => {
        const at = 0.12 + beat * 60 / 96;
        friction(at, 2100, 370, 0.052, -0.44, 0.38, 0.05, 0.19);
        mallet(at + 0.085, [55, 62, 69, 59][i], -0.62 + i * 0.39, 0.054);
      });
      break;
    case "export":
      friction(-0.8, 1130, 310, 0.05, -0.7, 0.45, 0.78, 1.28);
      paper(0.2, 1);
      break;
    case "math":
      // Exactly one octave, in parallel with the doubling of linear light.
      ring(-0.19, root * 4, 0.031, -0.44, 0.8, 5.2);
      ring(1.6, root * 8, 0.021, 0.44, 1.91, 3.74);
      break;
    case "draft":
      paper(.16,-1);
      contact(1.17, 350, .32, .042);
      break;
    case "local":
      paper(.32, 1);
      contact(1.19, 182, -.09, .083);
      contact(1.28, 312, -.06, .035);
      paper(3.59, -1);
      friction(-0.26, 1140, 190, 0.055, -0.3, 0.41, 0.79, 3.4);
      break;
  }
}

function arrange() {
  const notes: Note[] = [];
  const beat = 60 / 96;
  const rhythms = [
    [0.25, 1.5, 3, 5, 6.5], [0.5, 2.5, 4, 5.5, 7],
    [0, 1.5, 3.5, 4.5, 6], [1, 2, 4.5, 6, 7],
  ];
  phrases.forEach(([key, melody, answer, intensity], index) => {
    const chord = harmony[key];
    const start = index * 5;
    const shot = shots[index - 2]; // The first two phrases cover the aperture.
    if (shot) physicalCues(notes, shot.id, start, 440 * 2 ** ((chord[0] - 69) / 12));
    const sustained = shot?.reel === "local" || shot?.reel === "studio";
    const plucked = shot?.reel === "effects" || shot?.reel === "versions";
    const legato = shot?.reel === "darkroom";
    const add = (offset: number, midi: number, level: number, pan: number,
      attack: number, hold: number, tail: number, partial = 1) => {
      notes.push({
        at: start + offset, pitch: 440 * 2 ** ((midi - 69) / 12) * partial,
        level: intensity * level, pan, attack, hold, tail,
      });
    };

    chord.forEach((midi, i) => {
      const pan = [0, -0.38, 0.49, -0.6][i];
      const level = [0.062, 0.033, 0.025, 0.02][i];
      add(i * 0.061, midi, level, pan, 0.86 + i * 0.21, 3.63 - i * 0.25, 2.2);
      add(i * 0.11, midi, level * 0.33, -pan, 1.54, 2.5, 2.5, i ? 1.003 : 2.004);
    });

    // Drop the lead below the brush and the final breath. The lower line
    // carries the melody through these two gaps.
    // The mallets take the first bar on the moving colour wheels.
    const wheels = shot?.id === "mixer" || shot?.id === "grade";
    const lead = shot?.id === "brush" || shot?.id === "local" ? [] : melody;
    lead.forEach((midi, i) => {
      // Keep the timing and touch reproducible when scrubbing.
      const touch = Math.sin(index * 7.3 + i * 2.6);
      const pulse = rhythms[index % 4][i];
      if (wheels && pulse < 4) return;
      const at = pulse * beat + 0.019 * (1 + touch);
      const level = 0.065 + 0.009 * touch - i * 0.003;
      const pan = 0.27 + touch * 0.17;
      if (sustained || legato) {
        // Bowed middle register opens into the film lab's brighter octave.
        const register = sustained ? midi - 12 : midi;
        add(at, register, level * 0.65, pan, sustained ? 0.53 : 0.19, 0.22, 2.88);
        add(at + 0.08, register, level * 0.22, -pan, 0.42, 0.18, 2.51, 1.006);
        add(at, register, level * 0.13, -pan, 0.31, 0, 1.87, 2.002);
      } else {
        add(at, midi, level, pan, 0.011, 0, plucked ? 1.09 : 3.45);
        add(at, midi, level * 0.29, pan, 0.006, 0, plucked ? 0.42 : 1.34, 2.003);
        add(at, midi, level * 0.09, -pan, 0.003, 0, plucked ? 0.16 : 0.56, 4.14);
      }
    });

    answer.forEach((midi, i) => {
      const at = [0.28, 1.99, 3.16, 4.08][i] + 0.13 * (index % 3);
      add(at, midi, 0.044, -0.32, 0.26, 0.5, 1.93);
      add(at, midi, 0.011, -0.52, 0.35, 0.19, 1.67, 2.005);
    });

    // A felted kick and a dry rim answer just behind the beat. Take the
    // kit out entirely for local edits and the last three shots.
    if (shot?.reel === "light" || legato || shot?.reel === "effects") {
      const pattern = index % 2 ? [0, 3.5, 4.5] : [0, 2.75, 4, 6.5];
      for (const pulse of pattern) {
        const down = pulse % 4 === 0;
        notes.push({
          at: start + pulse * beat, pitch: 74, level: (down ? 0.085 : 0.043) * intensity,
          pan: 0, attack: 0.005, hold: 0, tail: 0.39, bend: 1.94,
        });
      }
      for (const pulse of [1, 5]) {
        const at = start + pulse * beat + 0.022;
        notes.push({
          at, pitch: 3430, level: 0.047 * intensity, pan: 0.24,
          attack: 0.003, hold: 0, tail: 0.087, noise: { to: 1120, endPan: 0.34 },
        });
        add(at - start, 62, 0.024, 0.15, 0.002, 0, 0.14);
      }
    }

    if (intensity >= 0.78 && !sustained && !wheels) {
      const pattern = index < 24 ? [0, 3, 4.5, 6.5] : [0, 1.5, 2.5, 4, 5.5, 6.5, 7.5];
      pattern.forEach((pulse, i) => {
        const string = [0, 2, 1, 3, 2, 1, 2][i];
        add(pulse * beat, chord[string] + 12, i ? 0.023 : 0.037, i % 2 ? 0.58 : -0.62, 0.017, 0, 0.91);
      });
    }
  });
  return notes.sort((a, b) => a.at - b.at);
}

// Every contact follows the same clock as the clay. Frequencies slide on
// an exponential pitch scale. A seek reconstructs both pitch and envelope.
function clayScore() {
  const notes: Note[] = [];
  function slide(at: number, pitch: number, to: number, length: number, level: number,
    timbre: OscillatorType = "sine", pan = 0) {
    const attack = Math.min(length / 7, .016);
    notes.push({ at: at - TITLE_SECONDS, pitch, pan, level: level * 1.9, attack, hold: 0,
      tail: length - attack, slide: { to, timbre } });
  }
  function chord(at: number, pitches: number[], length: number, level: number) {
    pitches.forEach((pitch, i) => slide(at + i * .042, pitch, pitch * .999, length, level,
      "sine", -.28 + i * .13));
  }
  chord(.01, [130.81,329.63,392,587.33], 2.12, .03);
  slide(.55,920,496,.07,.039);
  slide(.61,790,300,.09,.042);
  slide(1.07,320,89,.19,.085);
  slide(1.22,178,887,.53,.059,"triangle");
  slide(2.03,132,40,.62,.14);
  slide(2.05,634,70,.23,.068,"triangle");
  for (let k = 0; k < 42; k++) {
    const pitch = [392,783.99,1174,659,987,1568,523][k%7];
    slide(2.08+.035*k, pitch*1.1, pitch*.65, .046+(k%4)*.023, .022, "sine", .58*Math.sin(2.3*k));
  }
  chord(2.09,[98,196,293.67,440],1.86,.035);
  slide(3.53,170,703,1.25,.034);
  chord(4.51,[87.31,174.61,293.66,349.23,523.25],2.02,.039);
  [293.66,392,440,523.25,659.26,784].forEach((pitch, j) => {
    slide(5.4+j*.21,pitch,pitch,1,.041);
    slide(5.4+j*.21,1070,306,.042,.026,"triangle");
  });
  chord(6.8,[98,246.94,293.66,440],1.27,.04);
  slide(7.88,180,45,.19,.134);
  slide(7.91,1421,360,.096,.038,"triangle");
  slide(8.42,333,98,.15,.09);
  slide(8.46,1200,640,.064,.05);
  chord(8.73,[130.81,261.63,392,523.25,659.26,987.77],1.22,.045);
  return notes.sort((a, b) => a.at - b.at);
}

// Convert once at the transport boundary. All attacks and decays move with
// the camera. Pitches and the audio device's lookahead remain in real time.
const score = clayScore().concat(arrange().map(note => ({
  ...note,
  at: note.at / PLAYBACK_RATE,
  attack: note.attack / PLAYBACK_RATE,
  hold: note.hold / PLAYBACK_RATE,
  tail: note.tail / PLAYBACK_RATE,
})));

// One deterministic grain source for all sounds on this transport. Every
// contact has its own offset, resonant band, envelope and stereo movement.
function makeGrain(context: AudioContext) {
  const grain = context.createBuffer(1, 2 * context.sampleRate, context.sampleRate);
  const data = grain.getChannelData(0);
  let seed = 0x16769;
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    data[i] = seed / 0x80000000 - 1;
  }
  return grain;
}

// Reconstruct the current envelope on a seek, including ringing notes that
// began before the playhead. Nothing earlier is replayed or scheduled.
function sound(context: AudioContext, output: AudioNode, note: Note, origin: number, grain: AudioBuffer) {
  const at = origin + note.at;
  const peak = at + note.attack;
  const release = peak + note.hold;
  const end = release + note.tail;
  const now = Math.max(at, context.currentTime);
  if (end <= now) return;

  const envelope = context.createGain();
  const position = context.createStereoPanner();
  envelope.connect(position).connect(output);
  let source: AudioScheduledSourceNode;
  if (note.noise) {
    const friction = context.createBufferSource();
    friction.buffer = grain;
    friction.loop = true;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.82;
    const travel = (now - at) / (end - at);
    band.frequency.setValueAtTime(note.pitch * (note.noise.to / note.pitch) ** travel, now);
    band.frequency.exponentialRampToValueAtTime(note.noise.to, end);
    position.pan.setValueAtTime(note.pan + (note.noise.endPan - note.pan) * travel, now);
    position.pan.linearRampToValueAtTime(note.noise.endPan, end);
    friction.connect(band).connect(envelope);
    friction.start(now, (note.at * 1.719 + now - at) % grain.duration);
    source = friction;
  } else {
    const oscillator = context.createOscillator();
    const settle = at + 0.068 / PLAYBACK_RATE;
    if (note.slide) {
      const travel = (now - at) / (end - at);
      oscillator.type = note.slide.timbre;
      oscillator.frequency.setValueAtTime(note.pitch * (note.slide.to / note.pitch) ** travel, now);
      oscillator.frequency.exponentialRampToValueAtTime(note.slide.to, end);
    } else if (note.bend && now < settle) {
      const remaining = (settle - now) / (settle - at);
      oscillator.frequency.setValueAtTime(note.pitch * note.bend ** remaining, now);
      oscillator.frequency.exponentialRampToValueAtTime(note.pitch, settle);
    } else {
      oscillator.frequency.value = note.pitch;
    }
    position.pan.value = note.pan;
    oscillator.connect(envelope);
    oscillator.start(now);
    source = oscillator;
  }

  const gain = envelope.gain;
  if (note.slide) {
    const floor = .00001;
    const phase = now < peak ? (now-at)/note.attack : 1 - (now-peak)/note.tail;
    gain.setValueAtTime(floor * (note.level / floor) ** phase, now);
    if (now < peak) gain.exponentialRampToValueAtTime(note.level, peak);
    gain.exponentialRampToValueAtTime(floor, end);
    source.stop(end);
    return;
  }
  const fraction = now < peak ? (now - at) / note.attack : 0.001 ** (Math.max(0, now - release) / note.tail);
  gain.setValueAtTime(note.level * fraction, now);
  if (now < peak) gain.linearRampToValueAtTime(note.level, peak);
  if (now < release && note.hold) gain.setValueAtTime(note.level, release);
  gain.exponentialRampToValueAtTime(note.level * 0.001, end);
  source.stop(end);
}

function room(context: AudioContext, master: GainNode) {
  const dry = context.createGain();
  dry.connect(master);
  const soft = context.createBiquadFilter();
  soft.frequency.value = 1850;
  dry.connect(soft);
  // Two filtered reflections without a feedback loop.
  for (const [time, pan, level] of [[0.23, -0.71, 0.16], [0.472, 0.68, 0.093]]) {
    const delay = context.createDelay();
    delay.delayTime.value = time;
    const position = context.createStereoPanner();
    position.pan.value = pan;
    const send = context.createGain();
    send.gain.value = level;
    soft.connect(delay).connect(position).connect(send).connect(master);
  }
  return dry;
}

export class Overture {
  private context?: AudioContext;
  private master?: GainNode;
  private timer?: ReturnType<typeof setTimeout>;

  start(offsetSeconds: number): void {
    this.dispose();
    if (typeof AudioContext === "undefined" || !Number.isFinite(offsetSeconds)) return;
    try {
      const context = this.context = new AudioContext({ latencyHint: "interactive" });
      if (context.state !== "running") {
        void context.resume().catch(() => {
          if (this.context === context) this.dispose();
        });
      }
      const origin = context.currentTime - offsetSeconds / PLAYBACK_RATE;
      const master = this.master = context.createGain();
      master.gain.setValueAtTime(0, context.currentTime);
      master.gain.linearRampToValueAtTime(0.64, context.currentTime + 0.18);
      master.connect(context.destination);
      const output = room(context, master);
      const grain = makeGrain(context);
      let next = 0;
      const schedule = () => {
        if (context !== this.context) return;
        try {
          const horizon = context.currentTime + 1.25;
          while (next < score.length && origin + score[next].at < horizon) {
            sound(context, output, score[next++], origin, grain);
          }
          if (context.currentTime - origin >= phrases.length * 5 / PLAYBACK_RATE + 4) {
            this.dispose();
            return;
          }
          this.timer = setTimeout(schedule, 360);
        } catch {
          this.dispose();
        }
      };
      schedule();
    } catch {
      this.dispose();
    }
  }

  dispose(): void {
    clearTimeout(this.timer);
    const context = this.context;
    const master = this.master;
    this.context = undefined;
    this.master = undefined;
    this.timer = undefined;
    if (!context || context.state === "closed") return;
    const close = () => { void context.close().catch(() => {}); };
    if (context.state !== "running" || !master) {
      close();
      return;
    }
    const now = context.currentTime;
    const level = master.gain.value;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(level, now);
    master.gain.linearRampToValueAtTime(0, now + 0.035);
    setTimeout(close, 55);
  }
}
