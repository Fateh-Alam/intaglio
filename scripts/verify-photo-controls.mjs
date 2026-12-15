// Verify a finished, unfiltered run from check-photo-controls.mjs.
// Scores are measured before WebP compression. Report local deviations too:
// a small frame-wide mean can hide a pattern boundary that moved by a pixel.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) throw Error("Provide a photo trial directory");
const read = file => JSON.parse(readFileSync(join(dir, file), "utf8"));
const { photos, rows, effects, controls } = read("index.json");
const cases = read("cases.json");
const ids = Object.keys(cases);
assert.equal(photos.length, 3);
assert.equal(new Set(rows.map(r => r.id)).size, rows.length, "Duplicate trial labels");
assert.ok(rows.length >= controls && controls > 0 && effects > 0);
assert.equal(rows.filter(r => r.group === "Masked effects").length, effects);
assert.equal(rows.filter(r => /^fx\..+\.opacity$/.test(r.id)).length, effects);
const trials = new Map();
for (const row of rows) {
  assert.equal(row.values.length, row.refs.length, row.id);
  for (const id of row.refs) {
    assert.ok(Object.hasOwn(cases, id), row.id);
    if (!trials.has(id)) trials.set(id, row.id);
  }
  // A band may be absent on an individual photograph.
  assert.ok(photos.some(p => p.metrics[row.id].some(m => m.peak > 0)), row.id + " had no effect on any sample");
}
// A radial plate is well clear of the bottom-right corner on all samples.
// An unmasked effect could otherwise pass the response and cross-engine checks.
let protectedCorners = 0;
for (const [i, photo] of photos.entries()) {
  const { width, height } = photo;
  const readFrame = id => readFileSync(join(dir, "native" + i, id + ".rgba"));
  const reference = readFrame(0);
  assert.equal(reference.length, width * height * 4);
  // Even at maximum size, grain must not form flat, square colour patches.
  // Subtract the underlying photograph before comparing horizontal neighbours.
  const coarse = rows.find(r => r.id === "fx.film-grain.size");
  const grain = readFrame(coarse.refs[coarse.values.indexOf(Math.max(...coarse.values))]);
  let flat = 0;
  for (let y = 0; y < height; y++) {
    for (let k = (y * width + 1) * 4; k < (y + 1) * width * 4; k += 4) {
      const left = grain[k - 4] - reference[k - 4];
      const right = grain[k] - reference[k];
      if (Math.abs(left - right) <= 1) flat++;
    }
  }
  assert.ok(flat / ((width - 1) * height) < .5, photo.name + " coarse grain formed blocks");
  for (const row of rows.filter(r => r.group === "Masked effects")) {
    const frame = readFrame(row.refs.at(-1));
    assert.equal(frame.length, reference.length);
    let peak = 0;
    for (let y = Math.ceil(height * .9); y < height; y++) {
      for (let k = (y * width + Math.ceil(width * .9)) * 4; k < (y + 1) * width * 4; k++) {
        peak = Math.max(peak, Math.abs(frame[k] - reference[k]));
      }
    }
    assert.ok(peak <= 1, photo.name + " leaked outside " + row.id + " by " + peak);
    protectedCorners++;
  }
}
// Size 120 on the 288 × 189 Aurora yields 31.5 px cells. Check the
// local tail as well as the mean so a shifted row cannot hide in a frame.
// These settings put pixel centres on the exact cell edges. A different
// tie break at one boundary can replace a whole strip of the pattern.
const edgeTrials = new Set([
  "fx.mezzotint.size", "fx.seedy-bubbles.size", "fx.voxel.size",
  "fx.chevron-prism.size", "style.retrolux.Attic", "fx.prism.angle",
]);
const boundaryTrials = [
  ...edgeTrials,
  "look.injection-molded", "look.blueprint-model", "fx.glass-pixel.size",
  "fx.low-poly.size", "fx.digital-noise.size", "fx.film-grain.size",
  "fx.mosaic.detail", "fx.vitrine.size", "fx.pixelate.size",
  "mask.oil-paint", "fx.hex-glass.size", "fx.slit-scan.detail",
];
let worstBoundary = 0;
for (const id of boundaryTrials) {
  const row = rows.find(r => r.id === id);
  assert.ok(row, "Missing boundary trial " + id);
  for (const photo of photos) for (const ref of row.refs) {
    for (const engine of ["gl", "gpu"]) {
      const result = photo.frames[ref][engine];
      assert.ok(result && result.outside < (edgeTrials.has(id) ? .0001 : .001), [photo.name, id, engine, "cell boundary drift", result?.outside].join(" "));
      worstBoundary = Math.max(worstBoundary, result.outside);
    }
  }
}
const report = [];
for (const photo of photos) {
  const { name, frames, metrics } = photo;
  assert.equal(Object.keys(frames).length, ids.length, name);
  for (const row of rows) assert.equal(metrics[row.id].length, row.refs.length);
  for (const key of ids) {
    const {gl, gpu} = frames[key];
    assert.ok(gl, name + " missing WebGL " + key);
    // The web editor uses WebGL for non-canonical grade graphs.
    if (!cases[key].customNodes) assert.ok(gpu, name + " unexpected WebGPU fallback " + key);
    for (const [engine, result] of [["WebGL", gl], ["WebGPU", gpu]]) {
      if (!result) continue;
      const sample = { name, engine, id: Number(key), trial: trials.get(Number(key)), ...result };
      assert.ok(result.mean <= 1, "Mean RGB error exceeded one code value " + JSON.stringify(sample));
      report.push(sample);
    }
  }
  // A nearly white Bloom colour once gave just three levels at either
  // extreme, even in the strongest halo on any of these photographs.
  const tint = rows.find(row => row.id === "fx.bloom.tuning.3");
  const variation = value => metrics[tint.id][tint.values.indexOf(value)].peak;
  assert.ok(variation(-1) >= 4 && variation(1) >= 7, name + " weak Bloom tint");
  const black = id => metrics[id].at(-1).black;
  assert.ok(black("film.kodak_tri_x_400") < .05, name + " lost Press 400 shadow separation");
  assert.ok(black("grain") < metrics.grain[0].black + .08, name + " excessive grain clipping");
}
report.sort((a,b) => b.outside - a.outside);
writeFileSync(join(dir,"comparisons.json"), JSON.stringify(report));
console.log({controls, effects, protectedCorners, worstBoundary, trials:rows.length, native:ids.length * photos.length,
  webgl:report.filter(r => r.engine === "WebGL").length,
  webgpu:report.filter(r => r.engine === "WebGPU").length,
  worstMean:Math.max(...report.map(r=>r.mean)), worstLocal:report[0]});
