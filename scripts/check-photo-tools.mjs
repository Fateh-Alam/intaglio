// Run with node scripts/check-photo-tools.mjs [--save].
// The engine and worker entrypoint are the same ones used by web and desktop.
// Only the three bundled originals are read. Derived frames are test fixtures.
import { build } from "esbuild";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(import.meta.url);
const sharp = require(require.resolve("sharp", { paths: [require.resolve("next")] }));
sharp.concurrency(1);
sharp.cache(false);
const bundle = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export { processPhoto } from "./app/lib/photoJob";
    export { initial } from "./app/lib/photoTools";
  ` },
  bundle: true, write: false, format: "esm", platform: "node",
});
const { processPhoto, initial } = await import("data:text/javascript;base64," +
  Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const save = process.argv.includes("--save");
const root = save && await mkdtemp(join(process.platform === "darwin" ? "/private/tmp" : tmpdir(), "sg-photo-audit-"));
const controls = new Set();
let checks = 0, renders = 0;
const reports = [];
const linear = v => v <= 10 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4;
const encode = l => 255 * (l < 0.0031308 ? 12.92*l : 1.055*l**(1/2.4) - 0.055);
function compare(a, b) {
  let sum = 0, peak = 0, changed = 0;
  for (let i = 0; i < a.length; i++) {
    if (i % 4 === 3) { assert.equal(a[i], b[i]); continue; }
    const d = Math.abs(a[i] - b[i]);
    sum += d;
    if (d) changed++;
    peak = Math.max(d, peak);
  }
  return { mae: +(sum / (a.length * 0.75)).toFixed(5), peak, changed };
}

for (const [name, path] of [["Firebird", "public/demo.jpg"], ["Blue hour", "public/samples/blue-hour.png"],
  ["Aurora", "public/samples/aurora.jpg"]]) {
  const { data, info: { width, height } } = await sharp(path).resize(320, 320, { fit: "inside" })
    .removeAlpha().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const raw = { width, height, channels: 4 };
  const original = { width, height, data: new Uint8ClampedArray(data) };
  const soft = await sharp(data, { raw }).blur(2.5).raw().toBuffer();
  const derived = fn => {
    const pixels = original.data.slice();
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        for (let c = 0; c < 3; c++) {
          const i = 4 * (y * width + x) + c;
          pixels[i] = fn(data[i], x / width, y / height, c, i);
        }
    return { width, height, data: pixels };
  };
  const translate = frame => derived((_, x, y, c) => {
    const u = Math.round(x * width) - 4, v = Math.round(y * height) + 3;
    return u < 0 || v >= height ? 0 : frame.data[4 * (v * width + u) + c];
  });
  const left = derived((v, x, y, c, i) => x < 0.5 ? v : soft[i]);
  const right = derived((v, x, y, c, i) => x >= 0.5 ? v : soft[i]);
  const blurred = derived((v, x, y, c, i) => soft[i]);
  const dark = derived(v => encode(linear(v) / 4));
  const bright = derived((v, x, y) =>
    x > 0.13 && x < 0.36 && y > 0.2 && y < 0.41 ? 181 : encode(linear(v) * 4));
  const scan = derived((v, x, y, c) => encode([0.97, 0.67, 0.45][c] * Math.exp(-(y < 0.06 ? 0 : v / 90))));
  const depth = { width, height, data: Uint8Array.from({ length: width * height }, (_, i) =>
    Math.round(255 * Math.floor(i / width) / (height - 1))) };
  const inverted = { ...depth, data: depth.data.map(v => 255 - v) };
  const rows = [];
  const test = async (label, tool, variants) => {
    controls.add(label);
    const examples = [];
    for (const { frames = [original], map, ...options } of variants) {
      const out = await processPhoto({ tool, frames: [...frames], depth: map, hdr: false,
        options: { ...initial, align: false, ...options } });
      assert.equal(out.pixels.length, data.length);
      examples.push(out.pixels);
      renders++;
    }
    const delta = compare(examples[0], examples.at(-1));
    assert(delta.changed > 0, name + " did not respond to " + label);
    checks++;
    reports.push({ name, label, ...delta });
    rows.push({ label, examples });
    return examples;
  };

  const start = { x: 0.15, y: 0.22 }, end = { x: 0.75, y: 0.22 };
  const stroke = (heal, options) => ({ strokes: [{ source: { x: 0.15, y: 0.33 }, radius: 0.045,
    opacity: 1, points: [start, end], heal, ...options }] });
  const three = (a, b, c) => [a, b, c];
  for (const heal of [true, false]) {
    const label = heal ? "Heal" : "Clone";
    const path = await test(label + " path", "heal", [ {}, stroke(heal, { points: [start] }), stroke(heal) ]);
    await test(label + " source", "heal", three(.22,.5,.75).map(x => stroke(heal, { source: { x, y: .33 } })));
    await test(label + " radius", "heal", three(.002,.025,.12).map(radius => stroke(heal, { radius })));
    const op = await test(label + " opacity", "heal", three(0,.5,1).map(opacity => stroke(heal, { opacity })));
    assert.deepEqual(op[0], original.data);
    assert.deepEqual(op[2], path[2]);
    const whole = compare(op[2], op[0]).mae, half = compare(op[1], op[0]).mae;
    assert(Math.abs(half / whole - .5) < .08, label + " opacity should scale its effect");
    console.log(name, label + " half/full", (half / whole).toFixed(3));
  }
  await test("Heal or clone", "heal", [stroke(true), {}, stroke(false)]);
  for (const [key, values] of [
    ["texture", [0,1,2]], ["colour", [0,1,2]], ["light", [-1,0,1]], ["radius", [.001,.009,.06]],
  ]) {
    const images = await test("Frequency " + key, "separate", values.map(v =>
      ({ texture: key === "radius" ? 0 : 1, [key]: v })));
    if (key !== "radius") assert.deepEqual(images[1], original.data);
  }
  const lens = { aperture: 1.4, focus: 1, bloom: 0.3, map: depth };
  for (const [key, values] of [["focus",[0,.5,1]], ["aperture",[1,2.8,16]], ["blades",[0,5,6,8]],
    ["bloom",[0,.2,1]], ["map",[depth,inverted]]]) {
    const images = await test("Blur " + key, "blur", values.map(v => ({ ...lens, [key]: v })));
    if (key === "blades") for (let i = 1; i < images.length; i++) assert(compare(images[i-1], images[i]).changed);
    if (key === "bloom") {
      const clipped = images.map(pixels => pixels.reduce((n,v,i) => n + (i%4 !== 3 && v === 255),0));
      assert(clipped.at(-1) <= clipped[0] + .0005 * width * height, "Bloom clipped too many highlights");
      console.log(name, "clipped RGB counts at bloom 0 / .2 / 1", clipped.join(" / "));
    }
  }
  const corners = [{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}];
  for (let i = 0; i < 4; i++) {
    const outputs = await test("Perspective corner " + (i + 1), "perspective", [0,.04,.13].map(v =>
      ({ points: corners.map((p,k) => i === k ? {x:p.x?1-v:v,y:p.y?1-v:v} : p) })));
    assert.deepEqual(outputs[0], original.data);
  }

  const negative = { frames: [scan] };
  await test("Negative gamma", "negative", [.3,1,3].map(gamma => ({ ...negative, gamma })));
  await test("Negative mono", "negative", [negative, { ...negative, mono: true }]);
  await test("Negative base", "negative", [negative, { ...negative, base: { x:.47, y:.36 } }]);

  const merge = { frames: [original, dark, bright] };
  await test("Merge spacing", "merge", [.3,2,4].map(spacing => ({ ...merge, spacing })));
  const [ghost, corrected] = await test("Merge deghost", "merge", [merge, { ...merge, deghost: true }]);
  const clean = await processPhoto({ tool: "merge", frames: [original, dark, derived(v => encode(linear(v) * 4))],
    options: { ...initial, align: false, deghost: true }, hdr: false });
  renders++;
  const before = compare(ghost, clean.pixels).mae, after = compare(corrected, clean.pixels).mae;
  assert(after < before * .35, "Deghosting failed to suppress the moving object");
  console.log(name, "moving-object error, uncorrected / corrected", before, after);
  await test("Merge frames", "merge", [{ frames: [original, dark] }, merge]);
  await test("Merge alignment", "merge", [false,true].map(align => ({ align, frames:[original, translate(dark)] })));
  const hdr = await processPhoto({ tool: "merge", frames:[...merge.frames],
    options:{ ...initial, align:false }, hdr:true });
  const header = await sharp(Buffer.from(await hdr.blob.arrayBuffer())).metadata();
  assert.deepEqual([header.width, header.height, header.depth], [width, height, "ushort"]);
  renders++;

  const stack = { frames: [left,right] };
  await test("Stack radius", "stack", [.001,.01,.06].map(radius => ({ ...stack, radius })));
  await test("Stack frames", "stack", [{ frames:[left,blurred] }, stack]);
  const [off,on] = await test("Stack alignment", "stack", [false,true].map(align =>
    ({ align, frames:[left,translate(right)] })));
  assert(compare(on, data).mae < .5 * compare(off, data).mae, "Alignment did not restore focus");
  console.log(name, "focus reconstruction error, unaligned / aligned", compare(off,data).mae, compare(on,data).mae);

  if (save) {
    const thumb = 126, h = Math.round(thumb * height / width), pitch = h + 6;
    const layers = [];
    for (const [row, {label, examples}] of rows.entries()) {
      const top = row * pitch;
      layers.push({ input: Buffer.from('<svg width="133" height="28"><text x="5" y="18" fill="white" font-size="12">' +
        label + '</text></svg>'), left:0,top:top+Math.floor((h-28)/2) });
      for (const [column, pixels] of examples.entries()) {
        const input = await sharp(pixels, { raw }).resize(thumb,h).png().toBuffer();
        layers.push({ input, left:138+column*(thumb+3),top });
      }
    }
    await sharp({ create:{ width:660,height:rows.length*pitch,channels:3,background:"#171717" } })
      .composite(layers).png().toFile(join(root,name + ".png"));
  }
  assert.deepEqual(Buffer.from(original.data), data);
}
if (root) {
  console.log("Contact sheets and metrics", root);
  await writeFile(join(root,"measurements.json"),JSON.stringify(reports, null, 2));
}
console.log({ uniqueChecks: controls.size, comparisons: checks, renders });
