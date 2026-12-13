import { EFFECTS } from "../effects/catalog";
import { NEUTRAL_TUNING, hexRgb, type CreativeEffect } from "../effects/settings";
import { FILM_EMULATIONS } from "../../lib/filmEmulations";
import type { EditorSettings, AdjustmentLayer } from "../../types/editor";
import { shader } from "./gpu";
import { createGlyphCanvas } from "./creative/glyphAtlas";
import { rasterPlan } from "./creative/raster";
import { exposureMode } from "../studio/model";
import { exposureTexture } from "../studio/exposureAsset";

const files = new Map<string, Promise<string>>();
function read(name: string) {
  let promise = files.get(name);
  if (!promise) {
    promise = fetch("/engine/" + name + ".wgsl")
      .then((r) => {
        if (!r.ok) throw Error("Shader unavailable");
        return r.text();
      })
      .catch((e) => {
        files.delete(name);
        throw e;
      });
    files.set(name, promise);
  }
  return promise;
}
const cache = new WeakMap<GPUDevice, ReturnType<typeof prepare>>();
async function prepare(d: GPUDevice) {
  const layout = d.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} },
      { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: {} },
      { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
    ],
  });
  const pipelineLayout = d.createPipelineLayout({ bindGroupLayouts: [layout] });
  const shared = d.createShaderModule({
    code: (await Promise.all(["film", "display", "detail", "post"].map(read))).join("\n"),
  });
  const pipelines = new Map<string, Promise<GPURenderPipeline>>();
  const get = (name: string, format: GPUTextureFormat = "rgba16float", effect = -1) => {
    const key = name + format + ":" + effect;
    let entry = pipelines.get(key);
    if (!entry) {
      entry = (async () => {
        let program = shared;
        if (effect >= 0) {
          const [common, ...stages] = (await read("creative.generated")).split("\n// Effect function\n");
          program = d.createShaderModule({
            code: [
              common.replace("etchEffect0()", "etchEffect" + effect + "()"),
              stages[effect],
              await read("creative_vertex"),
            ].join("\n"),
          });
        }
        return d.createRenderPipelineAsync({
          layout: pipelineLayout,
          vertex: { module: program, entryPoint: effect < 0 ? "vs_post" : "vs_creative" },
          fragment: { module: program, entryPoint: name, targets: [{ format }] },
        });
      })();
      pipelines.set(key, entry);
    }
    return entry;
  };
  let raster: Promise<GPUComputePipeline> | undefined;
  return {
    get,
    layout,
    grid: () =>
      (raster ??= shader(d, "raster").then((module) =>
        d.createComputePipelineAsync({ layout: "auto", compute: { module, entryPoint: "raster" } }),
      )),
  };
}

type Context = {
  d: GPUDevice;
  commands: GPUCommandEncoder;
  sampler: GPUSampler;
  src: GPUTexture;
  empty: GPUTexture;
  make: (desc: GPUTextureDescriptor) => GPUTexture;
  uniform: (v: Float32Array<ArrayBuffer>) => GPUBufferBinding;
  buffer: (size: number, usage: number) => GPUBuffer;
  upload: (img: HTMLImageElement | HTMLCanvasElement, w: number, h: number, f: GPUTextureFormat) => GPUTexture;
  mask: (plate: AdjustmentLayer, base: GPUTexture, graded: GPUTexture, target: GPUTexture) => void;
};
export async function preparePost(
  d: GPUDevice,
  s: EditorSettings,
  w: number,
  h: number,
  fullW: number,
  fullH: number,
) {
  const film = FILM_EMULATIONS.findIndex((f) => f.id === s.filmEmulation);
  const stock = s.filmStock;
  const applyFilm = (film > 0 && s.filmEmulationStrength > 0) || !!stock?.exposureShift;
  const optical =
    s.godLightStrength > 0 ||
    s.vignette > 0 ||
    s.aberration > 0 ||
    s.filmBorder ||
    s.anamorphicStreaks > 0 ||
    s.grain > 0;
  const layers = (s.creativeEffects ?? []).filter((l) => l.enabled && l.opacity > 0);
  const second = s.secondExposure;
  const creative = layers.length > 0 || !!second;
  if (!creative && !applyFilm && !optical && !s.bloom && !s.halation) return null;
  let promise = cache.get(d);
  if (!promise) {
    promise = prepare(d).catch((e) => {
      cache.delete(d);
      throw e;
    });
    cache.set(d, promise);
  }
  const { get, layout, grid } = await promise;
  const stages = new Map<string, GPURenderPipeline>();
  const encoded: GPUTextureFormat = "rgba8unorm";
  const effects = new Map<CreativeEffect, GPURenderPipeline>();
  const needsGrid = layers.some((l) => l.effect === "pixel-sort" || l.effect === "dither");
  const add = async (name: string, format: GPUTextureFormat = "rgba16float") => {
    stages.set(name, await get(name, format));
  };
  const detail = Math.abs(s.sharpness) > 0.001 || Math.abs(s.structure) > 0.001 || s.noiseReduction > 0.001;
  await Promise.all([
    applyFilm && add("fs_film"),
    optical && add("fs_optical"),
    detail && add("fs_sharpen"),
    add("fs_display_encoded", creative ? "rgba16float" : encoded),
    (s.halation || s.bloom) && Promise.all(["fs_threshold", "fs_blur", "fs_composite"].map((name) => add(name))),
    creative && add("fs_copy", encoded),
    second && add("fs_second", second.maskPlateId ? "rgba16float" : encoded),
    ...layers.map(async (l) => {
      const index = EFFECTS.findIndex((def) => def.id === l.effect);
      if (index < 0) throw Error("Unknown effect.");
      effects.set(l, await get("main", l.maskPlateId ? "rgba16float" : encoded, index));
    }),
  ]);
  const raster = needsGrid ? await grid() : null;
  const controls = new Float32Array(72);
  controls.set([
    w,
    h,
    1 / w,
    1 / h,
    fullW,
    fullH,
    0,
    0,
    film,
    s.filmEmulationStrength,
    0,
    0,
    stock?.shadowGrain ?? -1,
    stock?.highlightGrain ?? 0,
    stock?.exposureShift ?? 0,
    0,
  ]);
  controls.set(stock ? hexRgb(stock.haloColor) : [1, 0.36, 0.08], 16);
  controls.set([1, s.sharpness, s.structure, s.noiseReduction], 19);
  controls.set(
    [
      s.godLightStrength,
      s.godLightX,
      s.godLightY,
      s.godLightSpecular,
      s.godLightRim,
      s.godLightFalloff,
      s.vignette,
      s.aberration,
      s.filmBorder ? (s.filmBorderStrength ?? 1) : 0,
      s.anamorphicStreaks,
      s.grain,
      0,
      s.godLightColorR,
      s.godLightColorG,
      s.godLightColorB,
      0,
      -1,
      -1,
      1,
      1,
      creative ? 0 : 1,
      0,
      0,
      0,
      0,
      0,
      1,
      1,
      0,
      0,
      1,
      1,
    ],
    36,
  );
  return ({ d, commands, sampler, make, src, empty, uniform, buffer, upload, mask }: Context) => {
    const texture = (format: GPUTextureFormat, width = w, height = h, storage = false) =>
      make({
        size: [width, height],
        format,
        usage:
          GPUTextureUsage.TEXTURE_BINDING |
          GPUTextureUsage.RENDER_ATTACHMENT |
          GPUTextureUsage.COPY_SRC |
          (storage ? GPUTextureUsage.STORAGE_BINDING : 0),
      });
    const slots = new Map<string, GPUTexture>();
    const next = (from: GPUTexture, format: GPUTextureFormat = "rgba16float") => {
      const key = slots.get(format) === from ? format + "2" : format;
      if (!slots.has(key)) slots.set(key, texture(format));
      return slots.get(key)!;
    };
    function draw(
      name: string | GPURenderPipeline,
      input: GPUTexture,
      target: GPUTexture,
      extra = empty,
      values = controls,
    ) {
      const group = d.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: uniform(values) },
          { binding: 1, resource: input.createView() },
          { binding: 2, resource: extra.createView() },
          { binding: 3, resource: sampler },
        ],
      });
      const pass = commands.beginRenderPass({
        colorAttachments: [{ view: target.createView(), loadOp: "clear", storeOp: "store" }],
      });
      pass.setPipeline(typeof name === "string" ? stages.get(name)! : name);
      pass.setBindGroup(0, group);
      pass.draw(6);
      pass.end();
      return target;
    }
    let current = src;
    if (applyFilm) current = draw("fs_film", current, next(current));
    for (const [strength, threshold, radius, mode] of [
      [s.halation, s.halationThreshold, s.halationRadius, 1],
      [s.bloom, s.bloomThreshold, s.bloomRadius, 0],
    ]) {
      if (!strength) continue;
      const rx = Math.max(1, Math.floor(fullW / 4)),
        ry = Math.max(1, Math.floor(fullH / 4));
      const gw = Math.min(rx, w),
        gh = Math.min(ry, h);
      const a = texture("rgba16float", gw, gh),
        b = texture("rgba16float", gw, gh);
      controls.set([threshold, mode, 0, 0, 0, 0, gw, gh, strength, mode], 24);
      draw("fs_threshold", current, a);
      controls.set([(2 * radius * gw) / rx, 0], 28);
      draw("fs_blur", a, b);
      controls.set([0, (2 * radius * gh) / ry], 28);
      draw("fs_blur", b, a);
      current = draw("fs_composite", current, next(current), a);
    }
    if (optical) current = draw("fs_optical", current, next(current));
    if (detail) current = draw("fs_sharpen", current, next(current));
    current = draw("fs_display_encoded", current, next(current, creative ? "rgba16float" : encoded));
    const apply = (id: string | null | undefined, paint: (dest: GPUTexture) => void) => {
      const plate = id ? s.adjustmentLayers.find((p) => p.id === id && p.maskIds.length) : undefined;
      if (id && !plate) return;
      const out = next(current, encoded);
      if (plate) {
        const scratch = next(current);
        paint(scratch);
        mask(plate, current, scratch, out);
      } else paint(out);
      current = out;
    };
    if (second)
      apply(second.maskPlateId, (out) => {
        const img = exposureTexture(second.assetId)?.image as HTMLImageElement;
        const p = controls.slice();
        p.set(
          [
            second.x,
            -second.y,
            Math.max(0.001, second.scale),
            (second.angle * Math.PI) / 180,
            w / h,
            img.naturalWidth / img.naturalHeight,
            second.opacity,
            exposureMode(second.blend),
            second.luminance ?? -1,
            Math.max(0.001, second.feather),
          ],
          8,
        );
        // Upload encoded RGBA explicitly. Some browser implementations
        // treat a tagged image copied into an unorm surface as linear RGB.
        const source = document.createElement("canvas");
        const width = (source.width = img.naturalWidth),
          height = (source.height = img.naturalHeight);
        const ctx = source.getContext("2d")!;
        ctx.drawImage(img, 0, 0);
        const other = make({
          size: [width, height],
          format: encoded,
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING,
        });
        d.queue.writeTexture(
          { texture: other },
          ctx.getImageData(0, 0, width, height).data,
          { bytesPerRow: 4 * width },
          [width, height],
        );
        draw("fs_second", current, out, other, p);
      });
    for (const l of layers)
      apply(l.maskPlateId, (out) => {
        const isGrid = l.effect === "pixel-sort" || l.effect === "dither";
        let pattern = empty;
        if (isGrid && raster) {
          const { width, height, constants, nx, ny, dispatches, bytes } = rasterPlan(l, w, h);
          const raw = draw("fs_copy", current, texture(encoded, width, height));
          pattern = texture(encoded, width, height, true);
          const params = buffer(constants.byteLength, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
          d.queue.writeBuffer(params, 0, constants);
          const errors = buffer(bytes, GPUBufferUsage.STORAGE);
          const group = d.createBindGroup({
            layout: raster.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: raw.createView() },
              { binding: 1, resource: pattern.createView() },
              { binding: 2, resource: { buffer: params } },
              { binding: 3, resource: { buffer: errors } },
            ],
          });
          const pass = commands.beginComputePass();
          pass.setPipeline(raster);
          pass.setBindGroup(0, group);
          for (let i = 0; i < dispatches; i++) pass.dispatchWorkgroups(nx, ny);
          pass.end();
        } else if (l.glyphs) {
          const atlas = createGlyphCanvas(l.glyphs);
          pattern = upload(atlas, atlas.width, atlas.height, encoded);
        }
        const p = new Float32Array([
          -1,
          -1,
          1,
          1,
          w,
          h,
          l.opacity,
          Math.max(1, Array.from(l.glyphs).length),
          l.size,
          l.detail,
          (l.angle * Math.PI) / 180,
          l.phase,
          ...hexRgb(l.shadow),
          0,
          ...hexRgb(l.light),
          0,
          0,
          0,
          0,
          0,
          ...(l.tuning ?? NEUTRAL_TUNING),
        ]);
        new Uint32Array(p.buffer, 80).set([0, +l.invert, +isGrid, 0]);
        draw(effects.get(l)!, current, out, pattern, p);
      });
    if (current.format !== encoded) current = draw("fs_copy", current, next(current, encoded));
    return current;
  };
}
