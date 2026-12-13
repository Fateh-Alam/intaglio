import { checkBudget, fromLinearRaw, hdrPng, promote, runTool, type Tool, type PhotoFrame, type Options, type Depth } from "./photoTools";
import { decodePng16, encodePng16 } from "./photoPng";
import { estimateAlignment, warpFrame, type Alignment } from "./photoRegistration";

export type PhotoInput = PhotoFrame
  | { width: number; height: number; png: Blob }
  | { width: number; height: number; pixels: Uint16Array };

export type Request = {
  tool: Tool;
  frames: PhotoInput[];
  options: Options;
  depth?: Depth;
  hdr: boolean;
};
export type Result = { alignments: Alignment[] } & (
  { blob: Blob; pixels?: never } | { pixels: Uint8ClampedArray<ArrayBuffer>; blob?: never }
);

async function decode(input: PhotoInput): Promise<PhotoFrame> {
  if ("data" in input) return input;
  if ("pixels" in input) return fromLinearRaw(input);
  const frame = decodePng16(new Uint8Array(await input.png.arrayBuffer()));
  if (!frame) throw Error("Unable to read the original 16-bit PNG.");
  return frame;
}

// Jobs own their transfer buffers. Forget each input once decoded so the
// browser can reclaim the original while subsequent files are processed.
export async function processPhoto({ tool, frames: inputs, options, depth, hdr }: Request): Promise<Result> {
  const multi = tool === "stack" || tool === "merge";
  if (hdr && tool !== "merge") throw Error("HDR output needs bracketed exposures.");
  if (!inputs.length || (multi && inputs.length < 2)) throw Error("Add another photo.");
  const { width, height } = inputs[0];
  const high = inputs.some(f => !("data" in f) || f.data instanceof Uint16Array);
  checkBudget(tool, width, height, inputs.length, high,
    Math.max(...inputs.map(f => "png" in f ? f.png.size : "pixels" in f ? f.pixels.byteLength : 0)));
  const frames: PhotoFrame[] = [];
  const alignments: Alignment[] = [];
  while (inputs.length) {
    const input = inputs.shift()!;
    if (input.width !== width || input.height !== height) throw Error("Use photos with matching dimensions.");
    let frame = await decode(input);
    if (frame.width !== width || frame.height !== height || frame.data.length !== width * height * 4)
      throw Error("The decoded dimensions differ from the preview.");
    if (high) frame = promote(frame);
    if (multi && options.align && frames.length) {
      const transform = estimateAlignment(frames[0], frame);
      alignments.push(transform);
      frame = warpFrame(frames[0], frame, transform);
    }
    frames.push(frame);
  }
  if (hdr) return { blob: await hdrPng(frames, options.spacing, options.deghost), alignments };
  const pixels = runTool(tool, frames, options, depth);
  frames.length = 0;
  if (pixels instanceof Uint16Array) return { blob: encodePng16({ width, height, data: pixels }), alignments };
  return { pixels, alignments };
}
