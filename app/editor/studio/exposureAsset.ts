import * as THREE from "three";
import type { AssetReference } from "../../types/document";
import { sha256Hex } from "../../lib/crypto";

const exposures = new Map<string, WeakRef<THREE.Texture>>();
const textureByBlob = new WeakMap<Blob, THREE.Texture>();
export const exposureTexture = (id: string) => exposures.get(id)?.deref();

export async function prepareExposure(id: string, blob: Blob) {
  let texture = textureByBlob.get(blob);
  if (!texture) {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      texture = new THREE.Texture(image);
      texture.colorSpace = THREE.NoColorSpace;
      texture.generateMipmaps = false;
      texture.minFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      textureByBlob.set(blob, texture);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  for (const [key, ref] of exposures) if (!ref.deref()) exposures.delete(key);
  exposures.set(id, new WeakRef(texture));
}

/** Store the imported source once as a hash-addressed, portable sRGB exposure. */
export async function makeExposureAsset(file: File): Promise<{ asset: AssetReference; blob: Blob }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPEG, PNG, or WebP for the second exposure.");
  const bitmap = await createImageBitmap(file);
  let blob: Blob;
  try {
    const scale = Math.min(1, 4096 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Silvergrain could not prepare the second exposure.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("Could not encode the exposure.")), "image/png"));
  } finally {
    bitmap.close();
  }
  const hash = await sha256Hex(blob);
  const id = "exposure-" + hash.slice(0, 32);
  await prepareExposure(id, blob);
  return { asset: { id, kind: "exposure", sha256: hash, byteLength: blob.size, mimeType: blob.type,
    path: "assets/exposures/" + hash + ".png", originalName: file.name }, blob };
}
