import type { RawDevelopState } from "../types/document";

export const RAW_EXTENSIONS = ["dng", "cr2", "cr3", "nef", "arw", "raf", "orf", "rw2"] as const;
export const STILL_FILE_ACCEPT = "image/jpeg,image/png,image/webp";

export interface RawDecodeResult {
  preview: Blob;
  pixels16: Uint16Array;
  width: number;
  height: number;
  metadata: Record<string, string | number | null>;
  rawDevelop: RawDevelopState;
}

export class RawDecodeError extends Error {
  constructor(public readonly code: "unsupported" | "corrupt" | "memory" | "cancelled", message: string) {
    super(message);
    this.name = "RawDecodeError";
  }
}

export const isRawFile = (file: Pick<File, "name" | "type">): boolean => {
  const extension = file.name.split(".").pop()?.toLowerCase();
  return RAW_EXTENSIONS.includes(extension as (typeof RAW_EXTENSIONS)[number]) || /^(image|application)\/(x-)?(adobe-dng|canon-cr2|canon-cr3|nikon-nef|sony-arw|fuji-raf|olympus-orf|panasonic-rw2)$/i.test(file.type);
};

// Keep RAW detection for direct drops and older integrations, but never load a decoder.
export async function decodeRawFile(
  _file: File,
  _state?: RawDevelopState,
  signal?: AbortSignal,
  _onProgress?: (progress: number, stage: string) => void,
): Promise<RawDecodeResult> {
  if (signal?.aborted) throw new RawDecodeError("cancelled", "RAW development was cancelled.");
  throw new RawDecodeError("unsupported", "This edition does not open camera RAW files. Convert the photo to JPEG, PNG, or WebP first.");
}
