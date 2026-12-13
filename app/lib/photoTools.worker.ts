import { processPhoto, type Request } from "./photoJob";

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const result = await processPhoto(data);
    self.postMessage(result, { transfer: result.pixels ? [result.pixels.buffer] : [] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
