import { describe, expect, it, vi } from "vitest";
import { createStreamingZip, readZipDirectory, readZipEntry, releaseContainerOutput } from "../../app/lib/intaglioContainerZip";
import { unzipSync, zipSync, strToU8 } from "fflate";
import { DEFAULT_SETTINGS, DEFAULT_ASSET_METADATA, DEFAULT_WATERMARK, serializeEditorSettings } from "../../app/editor/pageTypes";
import { DEFAULT_TEXT_OVERLAY } from "../../app/components/CinematicTextOverlay";
import { createIntaglioDocument, createRuntimeAssetStore } from "../../app/lib/intaglioDocument";
import { assertContainerStorageCapacity, createIntaglioContainer, openIntaglioContainer, preflightContainerStorage } from "../../app/lib/intaglioContainer";

const replaceManifest = async (archive: Blob, update: (manifest: Record<string, unknown>) => void): Promise<Blob> => {
  const entries = unzipSync(new Uint8Array(await archive.arrayBuffer()));
  const manifest = JSON.parse(new TextDecoder().decode(entries["manifest.json"])) as Record<string, unknown>;
  update(manifest);
  entries["manifest.json"] = strToU8(JSON.stringify(manifest));
  const manifestBytes = entries["manifest.json"];
  const digestInput = manifestBytes.buffer.slice(manifestBytes.byteOffset, manifestBytes.byteOffset + manifestBytes.byteLength) as ArrayBuffer;
  const hash = await crypto.subtle.digest("SHA-256", digestInput);
  const checksum = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
  entries["checksums.sha256"] = strToU8(`${checksum}  manifest.json\n`);
  return new Blob([zipSync(entries).slice().buffer]);
};

describe("Etch V2 containers", () => {
  it("preflights storage with deterministic size-specific failures", async () => {
    expect(() => assertContainerStorageCapacity(80 * 1024 * 1024, 120 * 1024 * 1024)).not.toThrow();
    expect(() => assertContainerStorageCapacity(80 * 1024 * 1024, null)).not.toThrow();
    expect(() => assertContainerStorageCapacity(80 * 1024 * 1024, 40 * 1024 * 1024)).toThrow(/needs about 80 MB.*40 MB available/i);
    await expect(preflightContainerStorage(1024)).resolves.toMatchObject({ requiredBytes: 1024 });
  });

  it("round-trips a portable project and preserves original bytes", async () => {
    const source = new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: "image/png" });
    const runtime = createRuntimeAssetStore(); runtime.sourceFile = source;
    const savedSettings = serializeEditorSettings({ ...DEFAULT_SETTINGS, brightness: 0.75 });
    const document = await createIntaglioDocument({
      title: "Fixture",
      sourceFile: source,
      sourceName: "fixture.png",
      imageInfo: { width: 2, height: 2, fileType: "image/png", fileSize: source.size },
      settings: DEFAULT_SETTINGS,
      textOverlay: DEFAULT_TEXT_OVERLAY,
      watermark: DEFAULT_WATERMARK,
      metadata: DEFAULT_ASSET_METADATA,
      exportFormat: "image/png",
      exportQuality: 100,
      exportScale: 1,
      exportRecipeId: null,
      history: [{ id: "history-1", timestamp: 42, action: "Exposure", settings: savedSettings }],
      historyIndex: 0,
      virtualCopies: [{ id: "copy-1", name: "Alternate", timestamp: 43, settings: savedSettings }],
      activeVirtualCopyId: "copy-1",
    });
    const archive = await createIntaglioContainer("project", document, runtime);
    const restored = await openIntaglioContainer(archive);
    expect(restored.manifest.formatVersion).toBe("2.0.0");
    expect(new Uint8Array(await restored.runtime.sourceFile!.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
    expect(restored.manifest.document.history[0].settings.brightness).toBe(0.75);
    expect(restored.manifest.document.virtualCopies[0].name).toBe("Alternate");
    expect(restored.manifest.document.activeVirtualCopyId).toBe("copy-1");
  });

  it("rejects legacy JSON and traversal entries", async () => {
    await expect(openIntaglioContainer(new Blob(["{}"]))).rejects.toThrow(/packaged Silvergrain/i);
    const malicious = zipSync({ "../escape": strToU8("bad"), "manifest.json": strToU8("{}"), "checksums.sha256": strToU8("") });
    expect(Object.keys(unzipSync(malicious))).toContain("../escape");
    await expect(openIntaglioContainer(new Blob([malicious.slice().buffer]))).rejects.toThrow(/unsafe path/i);
  });

  it("opens legacy intaglio-darkroom V2 archives alongside etch-darkroom archives", async () => {
    const runtime = createRuntimeAssetStore();
    const document = await createIntaglioDocument({
      title: "Legacy Compat Recipe",
      sourceFile: null,
      sourceName: "",
      imageInfo: null,
      settings: { ...DEFAULT_SETTINGS, filmEmulation: "wes_anderson" },
      textOverlay: DEFAULT_TEXT_OVERLAY,
      watermark: DEFAULT_WATERMARK,
      metadata: DEFAULT_ASSET_METADATA,
      exportFormat: "image/png",
      exportQuality: 100,
      exportScale: 1,
      exportRecipeId: null,
    });
    const currentArchive = await createIntaglioContainer("recipe", document, runtime);
    const currentRestored = await openIntaglioContainer(currentArchive);
    expect(currentRestored.manifest.appId).toBe("etch-darkroom");

    const legacyArchive = await replaceManifest(currentArchive, (manifest) => {
      manifest.appId = "intaglio-darkroom";
    });
    const legacyRestored = await openIntaglioContainer(legacyArchive);
    expect(legacyRestored.manifest.appId).toBe("intaglio-darkroom");
    expect(legacyRestored.manifest.document.editorSettingsSnapshot.filmEmulation).toBe("wes_anderson");
  });

  it("rejects unknown required capabilities before restoring the document", async () => {
    const runtime = createRuntimeAssetStore();
    const document = await createIntaglioDocument({ title: "Recipe", sourceFile: null, sourceName: "", imageInfo: null, settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK, metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100, exportScale: 1, exportRecipeId: null });
    const recipe = await createIntaglioContainer("recipe", document, runtime);
    const unsupported = await replaceManifest(recipe, (manifest) => { manifest.requiredCapabilities = ["grade-graph-v2", "future-neural-node"]; });
    await expect(openIntaglioContainer(unsupported)).rejects.toThrow(/unsupported capability/i);
  });

  it("rejects entries omitted from the manifest and checksum table", async () => {
    const runtime = createRuntimeAssetStore();
    const document = await createIntaglioDocument({ title: "Recipe", sourceFile: null, sourceName: "", imageInfo: null, settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK, metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100, exportScale: 1, exportRecipeId: null });
    const recipe = await createIntaglioContainer("recipe", document, runtime);
    const entries = unzipSync(new Uint8Array(await recipe.arrayBuffer()));
    entries["assets/luts/undeclared.cube"] = strToU8("LUT_3D_SIZE 2");
    const tampered = new Blob([zipSync(entries).slice().buffer]);
    await expect(openIntaglioContainer(tampered)).rejects.toThrow(/covered exactly once/i);
  });

  it("rejects runtime resources and local URLs inside portable document data", async () => {
    const runtime = createRuntimeAssetStore();
    const document = await createIntaglioDocument({ title: "Recipe", sourceFile: null, sourceName: "", imageInfo: null, settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK, metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100, exportScale: 1, exportRecipeId: null });
    const recipe = await createIntaglioContainer("recipe", document, runtime);
    const runtimeKey = await replaceManifest(recipe, (manifest) => {
      const packagedDocument = manifest.document as Record<string, unknown>;
      packagedDocument.compareTexture = { id: "gpu-resource" };
    });
    await expect(openIntaglioContainer(runtimeKey)).rejects.toThrow(/forbidden runtime key/i);
    const localUrl = await replaceManifest(recipe, (manifest) => {
      const packagedDocument = manifest.document as Record<string, unknown>;
      packagedDocument.previewUrl = "blob:https://intaglio.app/local-object";
    });
    await expect(openIntaglioContainer(localUrl)).rejects.toThrow(/local runtime reference/i);
  });

  it("keeps comparison snapshots project-only while embedding reusable recipe assets", async () => {
    const lut = new Blob(["LUT_3D_SIZE 2\n0 0 0\n"], { type: "application/x-cube-lut" });
    const comparison = new Blob([new Uint8Array([9, 8, 7])], { type: "image/webp" });
    const runtime = createRuntimeAssetStore();
    runtime.lutFiles.set("lut-fixture", lut);
    runtime.comparisonFiles.set("comparison-fixture", comparison);
    const lutHash = await hashBlob(lut);
    const comparisonHash = await hashBlob(comparison);
    const assets = [
      { id: "lut-fixture", kind: "lut" as const, sha256: lutHash, path: `assets/luts/${lutHash}.cube`, mimeType: lut.type, byteLength: lut.size },
      { id: "comparison-fixture", kind: "comparison" as const, sha256: comparisonHash, path: `assets/comparisons/${comparisonHash}.webp`, mimeType: comparison.type, byteLength: comparison.size },
    ];
    const document = await createIntaglioDocument({ title: "Recipe", sourceFile: null, sourceName: "", imageInfo: null, settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK, metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100, exportScale: 1, exportRecipeId: null, assets, history: [{ id: "history", timestamp: 1, action: "Not reusable", settings: serializeEditorSettings(DEFAULT_SETTINGS) }], virtualCopies: [{ id: "copy", name: "Project only", timestamp: 2, settings: serializeEditorSettings(DEFAULT_SETTINGS) }] });
    const restored = await openIntaglioContainer(await createIntaglioContainer("recipe", document, runtime));
    expect(restored.manifest.assets.map((asset) => asset.kind)).toEqual(["lut"]);
    expect(restored.runtime.lutFiles.get("lut-fixture")).toBeDefined();
    expect(restored.runtime.comparisonFiles.size).toBe(0);
    expect(restored.manifest.document.history).toEqual([]);
    expect(restored.manifest.document.virtualCopies).toEqual([]);
  });
});

async function hashBlob(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function fixtureProject(source: Blob) {
  const runtime = createRuntimeAssetStore();
  runtime.sourceFile = source;
  const document = await createIntaglioDocument({
    title: "Streaming fixture", sourceName: "source.png", sourceFile: source,
    imageInfo: { width: 2, height: 2, fileType: "image/png", fileSize: source.size },
    settings: DEFAULT_SETTINGS, textOverlay: DEFAULT_TEXT_OVERLAY, watermark: DEFAULT_WATERMARK,
    metadata: DEFAULT_ASSET_METADATA, exportFormat: "image/png", exportQuality: 100,
    exportScale: 1, exportRecipeId: null,
  });
  return { document, runtime };
}

describe("bounded project I/O", () => {
  it("keeps originals as MIME-typed slices, with no whole-file read on save or open", async () => {
    const source = new Blob([new Uint8Array(1024 * 1024), "ending"], { type: "image/png" });
    const wholeOriginal = vi.spyOn(source, "arrayBuffer");
    const { document, runtime } = await fixtureProject(source);
    const archive = await createIntaglioContainer("project", document, runtime);
    const wholeArchive = vi.spyOn(archive, "arrayBuffer");
    const slice = vi.spyOn(archive, "slice");
    const restored = await openIntaglioContainer(archive);
    expect(wholeOriginal).not.toHaveBeenCalled();
    expect(wholeArchive).not.toHaveBeenCalled();
    expect(slice.mock.calls.some(([start, end, mime]) => mime === "image/png" && end! - start! === source.size)).toBe(true);
    expect(restored.runtime.sourceFile!.size).toBe(source.size);
    expect(await restored.runtime.sourceFile!.slice(-6).text()).toBe("ending");
    URL.revokeObjectURL(restored.runtime.sourceUrl!);
  });

  it("opens deflated source images across multiple compressed input blocks", async () => {
    const bytes = new Uint8Array(600 * 1024);
    for (let start = 0; start < bytes.length; start += 65536) crypto.getRandomValues(bytes.subarray(start, start + 65536));
    const source = new Blob([bytes], { type: "image/png" });
    const { document, runtime } = await fixtureProject(source);
    const saved = await createIntaglioContainer("project", document, runtime);
    const repacked = new Blob([zipSync(unzipSync(new Uint8Array(await saved.arrayBuffer()))).slice().buffer]);
    const index = await readZipDirectory(repacked);
    expect(index.get(document.source!.path)?.method).toBe(8);
    const restored = await openIntaglioContainer(repacked);
    expect(await hashBlob(restored.runtime.sourceFile!)).toBe(await hashBlob(source));
    URL.revokeObjectURL(restored.runtime.sourceUrl!);
  });

  it("rejects damaged original bytes, duplicate checksums and mismatched local filenames", async () => {
    const { document, runtime } = await fixtureProject(new Blob(["original"]));
    const archive = await createIntaglioContainer("project", document, runtime);
    const bytes = new Uint8Array(await archive.arrayBuffer());
    const entries = unzipSync(bytes);
    const checksums = entries["checksums.sha256"];
    entries["checksums.sha256"] = new Uint8Array([...checksums, ...checksums]);
    await expect(openIntaglioContainer(new Blob([zipSync(entries).slice().buffer]))).rejects.toMatchObject({ code: "checksums" });
    const body = 30 + new DataView(bytes.buffer).getUint16(26, true);
    bytes[body] ^= 1;
    await expect(openIntaglioContainer(new Blob([bytes]))).rejects.toMatchObject({ code: "checksum" });
    bytes[30] ^= 1;
    await expect(openIntaglioContainer(new Blob([bytes]))).rejects.toMatchObject({ code: "invalid-zip" });
  });

  it("stops inflated output at the declared length and refuses oversized JSON before unpacking", async () => {
    const archive = zipSync({ "manifest.json": strToU8("a".repeat(1024)) });
    const view = new DataView(archive.buffer);
    const central = view.getUint32(archive.length - 6, true);
    view.setUint32(22, 1, true);
    view.setUint32(central + 24, 1, true);
    const file = new Blob([archive.slice().buffer]);
    const index = await readZipDirectory(file);
    await expect(readZipEntry(file, index.get("manifest.json")!)).rejects.toMatchObject({ code: "invalid-zip" });
    view.setUint32(central + 24, 64 * 1024 * 1024 + 1, true);
    await expect(openIntaglioContainer(new Blob([archive.slice().buffer]))).rejects.toMatchObject({ code: "metadata-size" });
  });

  it("rejects a missing or changed original before producing an unreadable save", async () => {
    const { document, runtime } = await fixtureProject(new Blob(["original"]));
    await expect(createIntaglioContainer("project", { ...document, source: null }, runtime)).rejects.toMatchObject({ code: "project-source" });
    await expect(createIntaglioContainer("project", { ...document, assets: [] }, runtime)).rejects.toMatchObject({ code: "project-source" });
    runtime.sourceFile = new Blob(["truncated"]);
    await expect(createIntaglioContainer("project", document, runtime)).rejects.toMatchObject({ code: "asset" });
  });

  it("keeps secure downloads available without OPFS or the WebKit writable stream API", async () => {
    vi.stubGlobal("window", { isSecureContext: true });
    vi.stubGlobal("FileSystemFileHandle", class {});
    const required = 1018 * 1024 * 1024;
    try {
      for (const storage of [{}, { getDirectory: async () => ({}), estimate: async () => ({ quota: 0 }) }]) {
        vi.stubGlobal("navigator", { storage });
        await expect(preflightContainerStorage(required)).resolves.toMatchObject({ requiredBytes: required, usesOpfs: false });
      }
    } finally { vi.unstubAllGlobals(); }
  });

  it("keeps real OPFS quota failures visible", async () => {
    vi.stubGlobal("FileSystemFileHandle", class { createWritable() {} });
    const required = 1018 * 1024 * 1024;
    try {
      vi.stubGlobal("navigator", { storage: { getDirectory: async () => ({}), estimate: async () => ({ quota: required - 1 }) } });
      await expect(preflightContainerStorage(required)).rejects.toMatchObject({ code: "insufficient-storage" });
      vi.stubGlobal("navigator", { storage: { getDirectory: async () => { throw new DOMException("Full", "QuotaExceededError"); } } });
      await expect(preflightContainerStorage(required)).rejects.toMatchObject({ code: "insufficient-storage" });
    } finally { vi.unstubAllGlobals(); }
  });

  it("waits for the disk and aborts on write failure without reading the next source block", async () => {
    const source = new Blob([new Uint8Array(1024 * 1024 + 1)]);
    const reads = vi.spyOn(source, "slice");
    const writer = { write: vi.fn().mockRejectedValue(new Error("Disk full")), abort: vi.fn(), close: vi.fn() };
    const directory = { getFileHandle: async () => ({ createWritable: async () => writer }), removeEntry: vi.fn() };
    vi.stubGlobal("navigator", { storage: { getDirectory: async () => directory } });
    try {
      await expect(createStreamingZip([{ path: "source", source, compress: false }], "application/zip", true)).rejects.toThrow("Disk full");
      expect(reads).toHaveBeenCalledTimes(1);
      expect(writer.abort).toHaveBeenCalledOnce();
      expect(writer.close).not.toHaveBeenCalled();
      expect(directory.removeEntry).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("never falls back to a memory-sized archive if temporary file creation fails", async () => {
    const source = new Blob(["original"]);
    const reads = vi.spyOn(source, "slice");
    const directory = { getFileHandle: async () => ({ createWritable: async () => { throw new Error("Denied"); } }), removeEntry: vi.fn() };
    vi.stubGlobal("navigator", { storage: { getDirectory: async () => directory } });
    try {
      await expect(createStreamingZip([{ path: "source", source, compress: false }], "application/zip", true)).rejects.toMatchObject({ code: "storage-unavailable" });
      expect(reads).not.toHaveBeenCalled();
      expect(directory.removeEntry).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it("closes an OPFS file before reading it, then removes it exactly once after use", async () => {
    const chunks: BlobPart[] = [];
    const writer = { write: async (chunk: Uint8Array<ArrayBuffer>) => { chunks.push(chunk); }, close: vi.fn() };
    const handle = {
      createWritable: async () => writer,
      getFile: async () => {
        expect(writer.close).toHaveBeenCalledOnce();
        return new File(chunks, "temporary");
      },
    };
    const directory = { getFileHandle: async () => handle, removeEntry: vi.fn() };
    vi.stubGlobal("navigator", { storage: { getDirectory: async () => directory } });
    try {
      const file = await createStreamingZip([{ path: "source", source: new Blob(["hello"]), compress: false }], "application/zip", true);
      expect(await (await readZipEntry(file, (await readZipDirectory(file)).get("source")!)).text()).toBe("hello");
      expect(directory.removeEntry).not.toHaveBeenCalled();
      await releaseContainerOutput(file);
      await releaseContainerOutput(file);
      expect(directory.removeEntry).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });
});
