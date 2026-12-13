let device: Promise<GPUDevice> | null = null;
const modules = new WeakMap<GPUDevice, Map<string, Promise<GPUShaderModule>>>();

export function webDevice() {
  if (!navigator.gpu) throw new Error("WebGPU unavailable.");
  if (!device)
    device = (async () => {
      const adapter = await navigator.gpu.requestAdapter();
      if (!adapter) throw new Error("No WebGPU adapter.");
      const result = await adapter.requestDevice();
      void result.lost.then(() => {
        device = null;
      });
      return result;
    })().catch((e) => {
      device = null;
      throw e;
    });
  return device;
}

export function shader(gpu: GPUDevice, name: string) {
  const cache = modules.get(gpu) ?? new Map<string, Promise<GPUShaderModule>>();
  modules.set(gpu, cache);
  let program = cache.get(name);
  if (!program) {
    program = fetch("/engine/" + name + ".wgsl")
      .then(async (response) => {
        if (!response.ok) throw new Error("This shader is unavailable offline.");
        const code = await response.text();
        return gpu.createShaderModule({ code });
      })
      .catch((e) => {
        cache.delete(name);
        throw e;
      });
    cache.set(name, program);
  }
  return program;
}
