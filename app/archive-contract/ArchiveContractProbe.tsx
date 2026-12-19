"use client";

import { useEffect, useState } from "react";
import { DEFAULT_TEXT_OVERLAY } from "../components/CinematicTextOverlay";
import { DEFAULT_ASSET_METADATA, DEFAULT_SETTINGS, DEFAULT_WATERMARK } from "../editor/pageTypes";
import { createIntaglioContainer, openIntaglioContainer, preflightContainerStorage, releaseContainerOutput } from "../lib/intaglioContainer";
import { createIntaglioDocument, createRuntimeAssetStore } from "../lib/intaglioDocument";

const SOURCE_BYTES = 65 * 1024 * 1024;

async function runProbe(): Promise<Record<string, unknown>> {
  const storage = await preflightContainerStorage(SOURCE_BYTES + 5 * 1024 * 1024);
  const mb = new Blob([new Uint8Array(1024 * 1024).fill(0x53)]);
  const source = new File(Array.from({ length: SOURCE_BYTES / mb.size }, () => mb), "source.bin", { type: "application/octet-stream" });
  const document = await createIntaglioDocument({
    title: "OPFS archive contract",
    sourceFile: source,
    sourceName: "large-source.bin",
    imageInfo: { width: 1, height: 1, fileType: source.type, fileSize: source.size },
    settings: DEFAULT_SETTINGS,
    textOverlay: DEFAULT_TEXT_OVERLAY,
    watermark: DEFAULT_WATERMARK,
    metadata: DEFAULT_ASSET_METADATA,
    exportFormat: "image/png",
    exportQuality: 100,
    exportScale: 1,
    exportRecipeId: null,
  });
  const runtime = createRuntimeAssetStore();
  runtime.sourceFile = source;
  const archive = await createIntaglioContainer("project", document, runtime);
  try {
    const signature = Array.from(new Uint8Array(await archive.slice(0, 4).arrayBuffer()), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const reopened = await openIntaglioContainer(archive);
    const restored = reopened.runtime.sourceFile;
    if (!restored || restored.size !== source.size ||
        (await restored.slice(0, 1).arrayBuffer()).byteLength !== 1 ||
        new Uint8Array(await restored.slice(-1).arrayBuffer())[0] !== 0x53)
      throw new Error("The original did not survive project restoration.");
    if (reopened.runtime.sourceUrl) URL.revokeObjectURL(reopened.runtime.sourceUrl);
    return { restoredBytes: restored.size, sourceBytes: source.size, archiveBytes: archive.size, diskBackedFile: archive instanceof File, signature, usesOpfs: storage.usesOpfs };
  } finally {
    await releaseContainerOutput(archive);
  }
}

export default function ArchiveContractProbe(): React.ReactElement {
  const [result, setResult] = useState<{ status: "running" | "passed" | "failed"; evidence?: Record<string, unknown>; error?: string }>({ status: "running" });
  useEffect(() => {
    void runProbe().then((evidence) => setResult({ status: "passed", evidence })).catch((error: unknown) => setResult({ status: "failed", error: error instanceof Error ? error.message : String(error) }));
  }, []);
  return <main className="min-h-screen bg-black p-8 font-mono text-white"><h1>Silvergrain archive contract probe</h1><output data-testid="archive-contract-result" data-status={result.status}>{JSON.stringify(result)}</output></main>;
}
