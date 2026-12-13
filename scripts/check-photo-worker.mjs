// Optional 24 MP CPU worker qualification. Run on an idle Mac from the project root.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { Worker } from "node:worker_threads";
import { buildSync } from "esbuild";

const width = 6000, height = 4000;
const mib = bytes => +(bytes / 2 ** 20).toFixed(1);
const elapsed = from => +(performance.now() - from).toFixed(1);
const digest = pixels => createHash("sha256").update(pixels).digest("hex");
const rss = () => process.memoryUsage.rss();

function checkPressure() {
  if (process.platform !== "darwin") throw Error("This check needs the Mac memory pressure monitor.");
  const report = execFileSync("/usr/bin/memory_pressure", ["-Q"], { encoding: "utf8" });
  const free = report.match(/free percentage:\s*(\d+)%/)?.[1];
  if (!free || Number(free) < 30) throw Error("Stop the check until memory pressure falls.");
  return Number(free);
}

checkPressure();
// Bundle the editor's worker and defaults together without changing public assets.
// The adapter supplies only the browser message API and host-side timing.
const bundle = buildSync({
  stdin: {
    contents: 'import "./app/lib/photoTools.worker"; import {initial} from "./app/lib/photoTools"; self.options = initial;',
    resolveDir: process.cwd(),
  },
  bundle: true, platform: "browser", target: "es2022", format: "iife", minify: true, write: false,
}).outputFiles[0].text;
const workerSource = [
  'const {parentPort} = require("node:worker_threads");',
  'let started;',
  'globalThis.self = {postMessage(result, options) {',
  '  parentPort.postMessage({...result, workerMs: performance.now() - started}, options.transfer);',
  '}};',
  bundle,
  'parentPort.once("message", frame => {',
  '  parentPort.postMessage({started: true});',
  '  started = performance.now();',
  '  self.onmessage({data: {tool:"separate", frames:[frame], options:self.options, hdr:false}});',
  '});',
].join("\n");

function fixture() {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      data[i] = (x + y) & 255;
      data[i + 1] = (x ^ y) & 255;
      data[i + 2] = (3 * x + 7 * y) & 255;
      data[i + 3] = 255;
    }
  }
  return data;
}

async function run(cancel) {
  const freePercent = checkPressure();
  const baseline = rss();
  // The host allocator can keep already freed pages resident after termination.
  // Even without reusing any of them, reserve room under 1 GiB for the next
  // 458 MiB of image buffers and worker startup.
  assert.ok(mib(baseline) < 460, "Stop before another 24 MP run at " + mib(baseline) + " MiB RSS");
  if (!cancel) assert.ok(process.memoryUsage().arrayBuffers < 8 * 2 ** 20, "Input still retained after cancellation");
  const data = fixture();
  const original = digest(data);
  const before = rss();
  const start = performance.now();
  const worker = new Worker(workerSource, { eval: true, execArgv: [] });
  let peak = before, started, cancelAt;
  let timer, timeout;
  try {
    const result = await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(Error("Worker timed out")), 120_000);
      worker.once("error", reject);
      worker.once("exit", code => {
        if (cancelAt && code === 1) resolve({ cancelRequestedMs: +(cancelAt - started).toFixed(1), terminationMs: elapsed(cancelAt) });
        else reject(Error("Worker exited without returning a result"));
      });
      worker.on("message", message => {
        if (message.started) { started = performance.now(); return; }
        if (message.error) { reject(Error(message.error)); return; }
        if (cancel) { reject(Error("Cancelled worker returned pixels")); return; }
        resolve({ pixels: message.pixels, workerMs: +message.workerMs.toFixed(1), roundTripMs: elapsed(start) });
      });
      timer = setInterval(() => {
        peak = Math.max(peak, rss());
        // Wait for the output copy and at least part of the first float plane.
        if (cancel && started && !cancelAt && elapsed(started) >= 150 && peak - before > 128 * 2 ** 20) {
          cancelAt = performance.now();
          worker.terminate().catch(reject);
        }
      }, 10);
      worker.postMessage({ width, height, data }, [data.buffer]);
      assert.equal(data.byteLength, 0, "Frame was not transferred");
    });
    peak = Math.max(peak, rss());
    if (!cancel) {
      const { pixels } = result;
      assert.ok(pixels instanceof Uint8ClampedArray);
      assert.equal(pixels.length, width * height * 4);
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] !== 255) throw Error("Alpha changed");
      result.sha256 = digest(pixels);
      assert.notEqual(result.sha256, original, "No visible edit");
      delete result.pixels;
    }
    return { freePercent, baselineMiB: mib(baseline), inputMiB: mib(before), sampledPeakMiB: mib(peak),
      growthMiB: mib(peak - baseline), ...result };
  } finally {
    clearInterval(timer);
    clearTimeout(timeout);
    await worker.terminate();
  }
}

const cancelled = await run(true);
cancelled.afterExitMiB = mib(rss());
// Worker exit and the host allocator returning pages need not coincide.
await new Promise(resolve => setTimeout(resolve, 1_000));
cancelled.afterOneSecondMiB = mib(rss());
const waitStart = performance.now();
while (mib(rss()) > 320 && elapsed(waitStart) < 4_000) {
  await new Promise(resolve => setTimeout(resolve, 250));
}
cancelled.waitForAllocatorMs = elapsed(waitStart);
cancelled.hostArrayBuffersMiB = mib(process.memoryUsage().arrayBuffers);
console.log("Cancellation", JSON.stringify(cancelled));
const retry = await run(false);
console.log(JSON.stringify({ width, height, retry, maxRssMiB: mib(process.resourceUsage().maxRSS * 1024) }, null, 2));
