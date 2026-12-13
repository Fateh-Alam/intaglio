import { shader, webDevice } from "./gpu";

export type Pixels = { pixels: Uint8Array; width: number; height: number; metal?: boolean };
export const COUNTS = 148480;
const WORDS = COUNTS + 4;
type Backend = "Metal" | "WebGPU" | "CPU";
export type Signal = { bins: Uint32Array; backend: Backend; full: boolean; hdr?: boolean };
const kernels = new WeakMap<GPUDevice, Promise<GPUComputePipeline>>();

export function cpuBins({ pixels: p, width, height }: Pixels) {
  const bins = new Uint32Array(WORDS);
  for (let i = 0; i < width * height; i++) {
    const j = i * 4;
    if (!p[j + 3]) continue;
    const r = p[j],
      g = p[j + 1],
      b = p[j + 2];
    const y = Math.floor((2126 * r + 7152 * g + 722 * b + 5000) / 10000);
    const x = Math.floor(((i % width) * 128) / width);
    for (let k = 0; k < 4; k++) {
      const v = k === 0 ? y : p[j + k - 1];
      bins[(256 * k + v) * 128 + x]++;
      bins[147456 + k * 256 + v]++;
    }
    const cb = Math.min(127, Math.max(0, 64 + Math.trunc(((b - y) * 63) / 237)));
    const cr = Math.min(127, Math.max(0, 64 - Math.trunc(((r - y) * 63) / 201)));
    bins[131072 + cr * 128 + cb]++;
    bins[COUNTS]++;
    if (Math.max(r, g, b) === 255) bins[COUNTS + 1]++;
    if (r + g + b === 0) bins[COUNTS + 2]++;
    if (r + g + b === 765) bins[COUNTS + 3]++;
  }
  return bins;
}

export async function webBins({ pixels, width, height }: Pixels) {
  const d = await webDevice();
  let kernel = kernels.get(d);
  if (!kernel) {
    kernel = shader(d, "scopes").then((module) =>
      d.createComputePipelineAsync({ layout: "auto", compute: { module, entryPoint: "scopes" } }),
    );
    kernels.set(d, kernel);
  }
  const pipeline = await kernel;
  if (Math.max(width, height) > d.limits.maxTextureDimension2D) throw new Error("Scope image exceeds GPU limits.");
  d.pushErrorScope("validation");
  let pending = true;
  const source = d.createTexture({
    size: [width, height],
    format: "rgba8unorm",
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  const bins = d.createBuffer({ size: WORDS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const read = d.createBuffer({ size: WORDS * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
  const region = d.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  try {
    d.queue.writeTexture({ texture: source }, pixels as Uint8Array<ArrayBuffer>, { bytesPerRow: width * 4 }, [
      width,
      height,
    ]);
    d.queue.writeBuffer(region, 0, new Uint32Array([0, 0, width, height, 0, 0, width, height]));
    const group = d.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: source.createView() },
        { binding: 1, resource: { buffer: bins } },
        { binding: 2, resource: { buffer: region } },
      ],
    });
    const commands = d.createCommandEncoder();
    const pass = commands.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, group);
    pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
    pass.end();
    commands.copyBufferToBuffer(bins, 0, read, 0, WORDS * 4);
    d.queue.submit([commands.finish()]);
    pending = false;
    const issue = await d.popErrorScope();
    if (issue) throw new Error(issue.message);
    await read.mapAsync(GPUMapMode.READ);
    return new Uint32Array(read.getMappedRange().slice(0));
  } finally {
    if (pending) void d.popErrorScope();
    source.destroy();
    bins.destroy();
    read.destroy();
    region.destroy();
  }
}

export async function measure(sample: Pixels, full: boolean, hdr = false): Promise<Signal> {
  if (sample.metal) {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const bins = new Uint32Array(await invoke<ArrayBuffer>("viewport_scopes", { full, hdr }));
      if (bins.length !== WORDS) throw new Error("Incomplete scope counters.");
      return { bins, backend: "Metal", full, hdr };
    } catch (error) {
      if (full || hdr) throw error;
    }
  }
  try {
    return { bins: await webBins(sample), backend: "WebGPU", full };
  } catch {
    return { bins: cpuBins(sample), backend: "CPU", full };
  }
}
