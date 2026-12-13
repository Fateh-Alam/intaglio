import { expect, it } from "vitest";
import { unzipSync } from "fflate";
import { DEFAULT_SETTINGS, DEFAULT_ASSET_METADATA, DEFAULT_WATERMARK } from "../../app/editor/pageTypes";
import { DEFAULT_TEXT_OVERLAY } from "../../app/components/CinematicTextOverlay";
import { createIntaglioDocument, createRuntimeAssetStore } from "../../app/lib/intaglioDocument";
import { createIntaglioContainer, openIntaglioContainer } from "../../app/lib/intaglioContainer";
import { capturePhotoTools, defaultEdit, restorePhotoTools, validatePhotoTools } from "../../app/lib/photoSessions";

async function fixture() {
  const runtime = createRuntimeAssetStore();
  const source = runtime.sourceFile = new Blob(["source"], { type: "image/png" });
  const doc = await createIntaglioDocument({
    title: "Photo tools", sourceFile: source, sourceName: "base.png",
    imageInfo: { width: 2, height: 2, fileType: source.type, fileSize: source.size },
    settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK,
    metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100, exportScale: 1, exportRecipeId: null,
  });
  const files = [new File(["second"], "additional.png", { type: "image/png" })];
  const map = { width: 2, height: 2, data: new Uint8Array([0, 64, 128, 255]) };
  const sample = { x: 0.2, y: 0.8 };
  runtime.photoFiles = await capturePhotoTools(doc, {
    last: "merge",
    edits: {
      blur: { ...defaultEdit, map },
      heal: { ...defaultEdit, anchor: sample, options: { ...defaultEdit.options, strokes: [
        { points: [{ x: 0.33, y: 0.5 }], heal: false, radius: 0.1, opacity: 1, source: sample },
      ] } },
      merge: { ...defaultEdit, files },
      stack: { ...defaultEdit, files },
    },
  });
  return { doc, runtime };
}

it("embeds shared frames once, rehydrates sampled data and keeps reusable recipes clean", async () => {
  const { doc, runtime } = await fixture();
  expect(runtime.photoFiles!.size).toBe(2);
  const project = await createIntaglioContainer("project", doc, runtime);
  const { manifest, runtime: reopened } = await openIntaglioContainer(project);
  expect(manifest.requiredCapabilities).toContain("photo-tools-v1");
  const { edits } = await restorePhotoTools(manifest.document, reopened);
  expect([...edits.blur!.map!.data]).toEqual([0, 64, 128, 255]);
  expect(edits.heal!.options.strokes[0].heal).toBe(false);
  expect(await edits.merge!.files[0].text()).toBe("second");
  expect(edits.stack!.files[0].name).toBe("additional.png");
  const recipe = await createIntaglioContainer("recipe", doc, runtime);
  const { manifest: portable } = await openIntaglioContainer(recipe);
  expect(portable.document.photoTools).toBeUndefined();
  expect(portable.requiredCapabilities).not.toContain("photo-tools-v1");
  expect(portable.assets).toEqual([]);
  expect(Object.keys(unzipSync(new Uint8Array(await recipe.arrayBuffer())))).toHaveLength(2);
  expect(doc.photoTools).toBeDefined();
});

it("rejects damaged or cross-photo drafts even when byte lengths match", async () => {
  const { doc, runtime } = await fixture();
  await expect(restorePhotoTools(doc, { ...runtime, sourceFile: new Blob(["alter!"]) })).rejects.toThrow(/original/);
  const id = doc.photoTools!.edits.stack!.frames[0].id;
  runtime.photoFiles!.set(id, new Blob(["broken"]));
  await expect(restorePhotoTools(doc, runtime)).rejects.toThrow(/original/);
  runtime.photoFiles!.delete(id);
  await expect(restorePhotoTools(doc, runtime)).rejects.toThrow(/original/);
});

it("rejects foreign frame references, unsafe names, invalid maps, orphaned media and out-of-bounds brush samples", async () => {
  const { doc } = await fixture();
  const invalid = (mutate: (edits: NonNullable<typeof doc.photoTools>["edits"]) => void) => {
    const clone = structuredClone(doc);
    mutate(clone.photoTools!.edits);
    expect(() => validatePhotoTools(clone)).toThrow(/Photo tools/);
  };
  invalid(edits => { edits.stack!.frames[0].id = doc.source!.id; });
  invalid(edits => { edits.stack!.frames[0].name = "../external.jpg"; });
  invalid(edits => { edits.blur!.depth!.width++; });
  invalid(edits => { delete edits.blur; });
  invalid(edits => { edits.heal!.settings.strokes[0].points[0].y = -0.5; });
  invalid(edits => { edits.heal!.settings.strokes[0].radius = Infinity; });
  invalid(edits => { edits.blur!.maskId = "unrelated"; });
});
