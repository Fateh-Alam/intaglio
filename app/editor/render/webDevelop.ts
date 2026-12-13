import { preparePost } from "./webPost";
import { exposureTexture } from "../studio/exposureAsset";
import type { Texture } from "three";
import type { AdjustmentLayer, EditorSettings, MaskLayer, BrushMaskLayer } from "../../types/editor";
import { DEFAULT_SETTINGS } from "../pageTypes";
import { nativeGradePath } from "./nativeGrade";
import type { ExportOptions } from "./ExportEngine";
import { shader, webDevice } from "./gpu";
import { plateRenderSettings, PLATE_NEUTRAL } from "./plateParams";
import { buildToneCurveTable, isIdentityCurveSet, TONE_CURVE_RESOLUTION } from "../../utils/spline";
import { MAX_MASK_PARTS, MAX_BRUSH_PARTS, linearGeometry, radialGeometry } from "../../lib/maskGeometry";
import { BrushTextureCache } from "./brushTextures";
import { cropSize } from "../../lib/cropGeometry";

// The native develop and plate shaders are used verbatim. Only the last
// pass writes to a browser storage texture for export.
const supported = new Set([
  ...Object.keys(PLATE_NEUTRAL),
  "crop",
  "rotate",
  "zoom",
  "lensDistortion",
  "keystoneH",
  "keystoneV",
  "anamorphicDistortion",
  "masks",
  "adjustmentLayers",
  "appliedRecipeId",
  "recipeIntensity",
  "compareTexture",
  "creativeEffects",
  "secondExposure",
  "filmStock",
  "filmEmulation",
  "filmEmulationStrength",
  "vignette",
  "grain",
  "aberration",
  "filmBorder",
  "filmBorderStrength",
  "anamorphicStreaks",
  "godLightStrength",
  "godLightX",
  "godLightY",
  "godLightColorR",
  "godLightColorG",
  "godLightColorB",
  "godLightSpecular",
  "godLightRim",
  "godLightFalloff",
  "bloom",
  "bloomRadius",
  "bloomThreshold",
  "halation",
  "halationRadius",
  "halationThreshold",
]);
export function supportsWebDevelop(s: EditorSettings) {
  if (
    (s.secondExposure && !exposureTexture(s.secondExposure.assetId)) ||
    s.adjustmentLayers.some((p) => p.params.lutTexture)
  )
    return false;
  if (s.masks.filter((m) => m.type === "brush").length > 8 || s.adjustmentLayers.length > 32) return false;
  return Object.keys(DEFAULT_SETTINGS).every((key) => {
    if (supported.has(key)) return true;
    const k = key as keyof EditorSettings;
    return s[k] === DEFAULT_SETTINGS[k] || JSON.stringify(s[k]) === JSON.stringify(DEFAULT_SETTINGS[k]);
  });
}

const bands = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"] as const;

// Float offsets follow Params in develop.wgsl and DevelopParams in params.rs.
function controls(s: EditorSettings, aspect: number, local: boolean) {
  const params = new Float32Array(128);
  const kelvin = 1e6 / Math.max(1, 1e6 / 6500 - 50 * s.temperature);
  params.set([
    s.brightness,
    s.contrast,
    s.highlights,
    s.shadows,
    s.whites,
    s.blacks,
    kelvin,
    s.tint,
    Number(s.protectHighlights),
    s.vibrance,
    s.saturation,
    s.dehaze,
    s.filmToeStrength,
    s.filmToeLength,
    s.filmShoulderStrength,
    s.filmShoulderLength,
    s.filmGamma,
    s.colorCrossover,
    s.lumaDesat,
    Number(!!s.lightCurve),
    -1,
    -1,
    1,
    1,
  ]);
  const protect = s.safeSkinEnabled ? 1 : s.skinProtect;
  let mixer = protect !== 0;
  bands.forEach((name, index) => {
    const h = s[`hsl${name}Hue`],
      c = s[`hsl${name}Sat`],
      l = s[`hsl${name}Lum`];
    if (h || c || l) mixer = true;
    params.set([h * 0.785, c, l * 0.15, 0], 24 + 4 * index);
  });
  const grade = s.colorGrading;
  const wheels = [grade.shadows, grade.midtones, grade.highlights];
  wheels.forEach((w, i) => params.set([w.h * 2 * Math.PI, w.s, w.l, 0], 56 + 4 * i));
  params.set(
    [
      grade.balance,
      protect,
      Number(!isIdentityCurveSet(s.curvePoints)),
      Number(mixer),
      Number(wheels.some((w) => w.s || w.l)),
      local ? s.sharpness : 0,
      local ? s.structure : 0,
      local ? s.noiseReduction : 0,
    ],
    68,
  );
  if (s.lutTexture) {
    const lut = s.lutTexture.userData;
    params.set([s.lutStrength, lut.lutSize ?? s.lutTexture.image.width, Number(s.lutStrength > 0), 0], 76);
    params.set(lut.domainMin ?? [0, 0, 0], 80);
    params.set(lut.domainMax ?? [1, 1, 1], 84);
  }
  const { x, y, width, height } = s.crop;
  const transformed =
    width !== 1 ||
    height !== 1 ||
    s.rotate ||
    s.zoom !== 1 ||
    s.lensDistortion ||
    s.anamorphicDistortion ||
    s.keystoneH ||
    s.keystoneV;
  params.set(
    [
      x,
      y,
      width,
      height,
      (s.rotate * Math.PI) / 180,
      s.zoom || 1,
      s.lensDistortion,
      s.anamorphicDistortion,
      s.keystoneH,
      s.keystoneV,
      aspect,
      Number(!!transformed),
      0,
      0,
      1,
      1,
      0,
      0,
      1,
      1,
    ],
    88,
  );
  return params;
}

function maskData(s: EditorSettings, layer: AdjustmentLayer, aspect: number) {
  const parts = layer.maskIds.map((id) => s.masks.find((m) => m.id === id)).filter((m): m is MaskLayer => !!m);
  if (parts.length > MAX_MASK_PARTS) throw new Error("Layer exceeds the mask limit.");
  const values = new Float32Array(8 + 20 * MAX_MASK_PARTS);
  const { x, y, width, height } = s.crop;
  values.set([parts.length, aspect, layer.opacity ?? 1, 0, x, y, width, height]);
  const brushes: BrushMaskLayer[] = [];
  for (const [i, m] of parts.entries()) {
    const record = values.subarray(8 + 20 * i);
    record[1] = m.blendMode === "SUBTRACT" ? 1 : m.blendMode === "INTERSECT" ? 2 : 0;
    record[4] = m.opacity ?? 1;
    if (m.type === "radial") {
      const g = radialGeometry(m.params, aspect);
      record[0] = 1;
      record[2] = Number(g.invert);
      record[5] = g.feather;
      record[6] = g.angle;
      record.set([g.cx, g.cy, g.rx, g.ry], 12);
    } else if (m.type === "linear") {
      const g = linearGeometry(m.params, aspect);
      record[0] = 2;
      record[2] = Number(g.invert);
      record.set([g.start.x, g.start.y, g.end.x, g.end.y], 16);
    } else if (m.type === "luminosity") {
      record[0] = m.params.colorSpace ? 3 : 6;
      record[5] = m.params.feather ?? 0;
      record[7] = m.params.target;
      record[8] = m.params.range;
    } else if (m.type === "colorRange") {
      record[0] = m.params.colorSpace ? 5 : 7;
      const a = m.params;
      record.set(
        [a.targetHue > 1 ? a.targetHue / 360 : a.targetHue, a.hueWidth, a.targetChroma ?? 0, a.chromaRange ?? 0],
        7,
      );
    } else {
      record[0] = 4;
      record[3] = brushes.length;
      brushes.push(m);
    }
  }
  if (brushes.length > MAX_BRUSH_PARTS) throw new Error("Layer exceeds the brush limit.");
  return { values, brushes };
}

async function compile(d: GPUDevice) {
  const source = await Promise.all(
    ["display", "detail", "develop", "detail-output"].map(async (name) => {
      const response = await fetch("/engine/" + name + ".wgsl");
      if (!response.ok) throw new Error("WebGPU shader unavailable.");
      return response.text();
    }),
  );
  const developModule = d.createShaderModule({ code: source.join("\n") });
  const F = GPUShaderStage.FRAGMENT;
  const color = d.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: F | GPUShaderStage.VERTEX, buffer: {} },
      { binding: 1, visibility: F, texture: {} },
      { binding: 2, visibility: F, sampler: {} },
      { binding: 3, visibility: F, texture: { sampleType: "unfilterable-float" } },
      { binding: 4, visibility: F, texture: { viewDimension: "3d" } },
    ],
  });
  const mask = d.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: F, buffer: {} },
      ...[1, 2, 3, 4].map((binding) => ({ binding, visibility: F, texture: {} })),
    ],
  });
  const render = (entryPoint: string, layouts: GPUBindGroupLayout[], format: GPUTextureFormat = "rgba16float") =>
    d.createRenderPipelineAsync({
      layout: d.createPipelineLayout({ bindGroupLayouts: layouts }),
      vertex: { module: developModule, entryPoint: "vs_main" },
      fragment: { module: developModule, entryPoint, targets: [{ format }] },
    });
  const mipModule = await shader(d, "mips");
  const [develop, plate, studio, finish, mips] = await Promise.all([
    render("fs_main", [color]),
    render("fs_plate", [color, mask]),
    render("fs_studio_mask", [color, mask], "rgba8unorm"),
    d.createComputePipelineAsync({ layout: "auto", compute: { module: developModule, entryPoint: "finish" } }),
    d.createRenderPipelineAsync({
      layout: "auto",
      vertex: { module: mipModule, entryPoint: "vs_main" },
      fragment: { module: mipModule, entryPoint: "fs_main", targets: [{ format: "rgba8unorm-srgb" }] },
    }),
  ]);
  return { develop, plate, studio, finish, color, mask, mips };
}
const programs = new WeakMap<GPUDevice, ReturnType<typeof compile>>();

export type LiveSurface = { canvas: HTMLCanvasElement; source?: GPUTexture; device?: GPUDevice };
export async function webDevelop(
  texture: Texture,
  settings: EditorSettings,
  options: ExportOptions,
  width: number,
  height: number,
  live?: LiveSurface,
) {
  const image = texture.image;
  if (
    !(image instanceof HTMLImageElement || image instanceof HTMLCanvasElement) ||
    !supportsWebDevelop(settings) ||
    nativeGradePath(options.gradeGraph)
  )
    return null;
  const sw = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const sh = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const native = cropSize(sw, sh, settings.crop);
  if (
    (!live && (width !== native.width || height !== native.height)) ||
    sw * sh > 32000000 ||
    width * height > 32000000
  )
    return null;
  const d = await webDevice();
  const stride = Math.ceil((width * 4) / 256) * 256;
  if (Math.max(sw, sh, width, height) > d.limits.maxTextureDimension2D || stride * height > d.limits.maxBufferSize)
    return null;
  let program = programs.get(d);
  if (!program) {
    program = compile(d).catch((e) => {
      programs.delete(d);
      throw e;
    });
    programs.set(d, program);
  }
  const pipelines = await program;
  const post = await preparePost(d, settings, width, height, native.width, native.height);
  options.signal?.throwIfAborted();
  const allocate: (GPUBuffer | GPUTexture)[] = [];
  const brushes = new BrushTextureCache();
  const make = (desc: GPUTextureDescriptor) => {
    const t = d.createTexture(desc);
    allocate.push(t);
    return t;
  };
  const buffer = (size: number, usage: number) => {
    const b = d.createBuffer({ size, usage });
    allocate.push(b);
    return b;
  };
  const uniform = (v: Float32Array<ArrayBuffer>) => {
    const b = buffer(v.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    d.queue.writeBuffer(b, 0, v);
    return { buffer: b };
  };
  const sampled = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;
  const upload = (input: HTMLImageElement | HTMLCanvasElement, w: number, h: number, format: GPUTextureFormat) => {
    const transformed =
      settings.rotate ||
      settings.lensDistortion ||
      settings.keystoneV ||
      settings.keystoneH ||
      settings.anamorphicDistortion ||
      settings.zoom !== 1;
    const mipLevelCount =
      format === "rgba8unorm-srgb" && (transformed || live) ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    const t = make({ size: [w, h], format, mipLevelCount, usage: sampled | GPUTextureUsage.RENDER_ATTACHMENT });
    d.queue.copyExternalImageToTexture(
      { source: input },
      { texture: t, colorSpace: "srgb", premultipliedAlpha: false },
      [w, h],
    );
    return t;
  };
  const size: GPUExtent3D = [width, height];
  const aspect = sw / sh;
  // Record draw calls synchronously so concurrent batch jobs cannot nest
  // their device error scopes across an await.
  d.pushErrorScope("out-of-memory");
  d.pushErrorScope("validation");
  let pending = true;
  try {
    const cached = live?.device === d ? live.source : undefined;
    let src = cached ?? upload(image, sw, sh, "rgba8unorm-srgb");
    const original = src;
    const sampler = d.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    const work = () =>
      make({
        size,
        format: "rgba16float",
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
    const targets = [work()];
    if (settings.adjustmentLayers.length) targets.push(work());
    const lut = settings.lutTexture?.image;
    const edge = lut?.width ?? 1;
    if (lut && (!(lut.data instanceof Uint16Array) || lut.data.length !== 4 * edge ** 3 || edge > 128))
      throw new Error("Unsupported cube.");
    const cube = make({ size: [edge, edge, edge], dimension: "3d", format: "rgba16float", usage: sampled });
    if (lut)
      d.queue.writeTexture(
        { texture: cube },
        lut.data as Uint16Array<ArrayBuffer>,
        { bytesPerRow: 8 * edge, rowsPerImage: edge },
        [edge, edge, edge],
      );
    const commands = d.createCommandEncoder();
    // Corrected and rotated images may read many source pixels per
    // destination pixel. Average in linear light, as in etch-core/mips.rs.
    for (let level = 1; !cached && level < src.mipLevelCount; level++) {
      const view = (baseMipLevel: number) => src.createView({ baseMipLevel, mipLevelCount: 1 });
      const group = d.createBindGroup({
        layout: pipelines.mips.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: view(level - 1) },
          { binding: 1, resource: sampler },
        ],
      });
      const pass = commands.beginRenderPass({
        colorAttachments: [{ view: view(level), loadOp: "clear", storeOp: "store" }],
      });
      pass.setPipeline(pipelines.mips);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    }
    const empty = make({ size: [1, 1], format: "rgba8unorm", usage: sampled });
    const bindMasks = (pass: GPURenderPassEncoder, layer: AdjustmentLayer) => {
      const block = maskData(settings, layer, aspect);
      const entries: GPUBindGroupEntry[] = [{ binding: 0, resource: uniform(block.values) }];
      for (let i = 0; i < MAX_BRUSH_PARTS; i++) {
        const part = block.brushes[i];
        const c = part ? (brushes.get(part, aspect, false).image as HTMLCanvasElement) : null;
        entries.push({
          binding: i + 1,
          resource: (c ? upload(c, c.width, c.height, "rgba8unorm") : empty).createView(),
        });
      }
      pass.setBindGroup(1, d.createBindGroup({ layout: pipelines.mask, entries }));
    };
    const masked = (layer: AdjustmentLayer, base: GPUTexture, graded: GPUTexture, target: GPUTexture) => {
      const group = d.createBindGroup({
        layout: pipelines.color,
        entries: [
          { binding: 0, resource: uniform(controls(settings, aspect, false)) },
          { binding: 1, resource: base.createView() },
          { binding: 2, resource: sampler },
          { binding: 3, resource: graded.createView() },
          { binding: 4, resource: cube.createView() },
        ],
      });
      const pass = commands.beginRenderPass({
        colorAttachments: [{ view: target.createView(), loadOp: "clear", storeOp: "store" }],
      });
      pass.setPipeline(pipelines.studio);
      pass.setBindGroup(0, group);
      bindMasks(pass, layer);
      pass.draw(6);
      pass.end();
    };
    let index = 0;
    for (const layer of [null, ...settings.adjustmentLayers]) {
      if (layer && (layer.enabled === false || layer.opacity === 0)) continue;
      const s = layer ? plateRenderSettings(settings, layer.params) : settings;
      const curves = make({ size: [TONE_CURVE_RESOLUTION, 1], format: "rgba32float", usage: sampled });
      d.queue.writeTexture(
        { texture: curves },
        buildToneCurveTable(s.curvePoints) as Float32Array<ArrayBuffer>,
        {},
        [TONE_CURVE_RESOLUTION, 1],
      );
      const group = d.createBindGroup({
        layout: pipelines.color,
        entries: [
          { binding: 0, resource: uniform(controls(s, aspect, !!layer)) },
          { binding: 1, resource: src.createView() },
          { binding: 2, resource: sampler },
          { binding: 3, resource: curves.createView() },
          { binding: 4, resource: cube.createView() },
        ],
      });
      const out = targets[index++ % targets.length];
      const pass = commands.beginRenderPass({
        colorAttachments: [{ view: out.createView(), loadOp: "clear", storeOp: "store" }],
      });
      pass.setPipeline(layer ? pipelines.plate : pipelines.develop);
      pass.setBindGroup(0, group);
      if (layer) {
        bindMasks(pass, layer);
      }
      pass.draw(6);
      pass.end();
      src = out;
    }
    const dest = post
      ? post({ d, commands, sampler, make, src, empty, uniform, buffer, upload, mask: masked })
      : make({
          size,
          format: "rgba8unorm",
          usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC,
        });

    if (!post) {
      const group = d.createBindGroup({
        layout: pipelines.finish.getBindGroupLayout(0),
        entries: [
          { binding: 1, resource: src.createView() },
          { binding: 2, resource: sampler },
          { binding: 5, resource: dest.createView() },
          {
            binding: 6,
            resource: uniform(
              new Float32Array([settings.sharpness, settings.structure, settings.noiseReduction, 0]),
            ),
          },
        ],
      });
      const pass = commands.beginComputePass();
      pass.setPipeline(pipelines.finish);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
      pass.end();
    }
    const retainSource = () => {
      if (live && !cached) {
        live.source?.destroy();
        live.source = original;
        live.device = d;
        allocate.splice(allocate.indexOf(original), 1);
      }
    };
    // WebKit can clear a WebGPU drawable before WebGL imports it. Stage
    // its fitted frame through a mapped buffer, keeping the source resident.
    if (live && !/Apple/i.test(navigator.vendor)) {
      const canvas = live.canvas;
      const ctx = canvas.getContext("webgpu");
      if (!ctx) throw Error("Missing GPU canvas.");
      if (live.device !== d || canvas.width !== width || canvas.height !== height || !cached) {
        canvas.width = width;
        canvas.height = height;
        ctx.configure({
          device: d,
          format: "rgba8unorm",
          alphaMode: "premultiplied",
          usage: GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
        });
      }
      commands.copyTextureToTexture({ texture: dest }, { texture: ctx.getCurrentTexture() }, size);
      d.queue.submit([commands.finish()]);
      pending = false;
      const checks = await Promise.all([d.popErrorScope(), d.popErrorScope()]);
      for (const error of checks) if (error) throw Error(error.message);
      options.signal?.throwIfAborted();
      retainSource();
      return canvas;
    }
    const read = buffer(stride * height, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    commands.copyTextureToBuffer({ texture: dest }, { buffer: read, bytesPerRow: stride }, size);
    d.queue.submit([commands.finish()]);
    pending = false;
    const issues = await Promise.all([d.popErrorScope(), d.popErrorScope()]);
    for (const issue of issues) if (issue) throw new Error(issue.message);
    await read.mapAsync(GPUMapMode.READ);
    options.signal?.throwIfAborted();
    const bytes = new Uint8Array(read.getMappedRange());
    retainSource();
    const canvas = live?.canvas ?? document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const pixels = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++)
      pixels.data.set(bytes.subarray(y * stride, y * stride + width * 4), y * width * 4);
    ctx.putImageData(pixels, 0, 0);
    return canvas;
  } finally {
    if (pending) {
      void d.popErrorScope();
      void d.popErrorScope();
    }
    for (const resource of allocate) resource.destroy();
    brushes.dispose();
  }
}
