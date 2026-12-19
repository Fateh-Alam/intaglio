// One place for the things the web and the macOS app do differently: saving
// files and showing system dialogs. The desktop side lives in src-tauri/src/lib.rs.

import type { InvokeArgs, InvokeOptions } from "@tauri-apps/api/core";
import { MAX_CONTAINER_BYTES } from "../types/document";

// Matches project_io::CHUNK_BYTES. Only one range crosses the bridge at a time.
const NATIVE_CHUNK_BYTES = 4 * 1024 * 1024;

/** True inside the Tauri desktop app, false in a browser. */
export function isDesktopApp(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

/** WebKit can report a coarse primary pointer with zero maxTouchPoints. */
export function usesTouchControls(): boolean {
  return window.matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia("(max-width: 767px)").matches);
}

// Loaded on demand so the web bundle never pulls in the Tauri bridge.
async function invokeDesktop<T>(command: string, args?: InvokeArgs, options?: InvokeOptions): Promise<T> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args, options);
}

// Only explicit saves reach this point. Draft writes and previews stay private.
const saveListeners = new Set<(filename: string) => void>();
export function onFileSaved(listener: (filename: string) => void) {
  saveListeners.add(listener);
  return () => { saveListeners.delete(listener); };
}

function fileSaved(filename: string) {
  for (const listener of saveListeners) {
    try { listener(filename); } catch { /* Optional feedback cannot fail a completed save. */ }
  }
}

/**
 * Saves a file the user asked for. The browser downloads it; the desktop app
 * shows the native Save sheet with `filename` suggested. Resolves `false` if
 * the user cancels the sheet.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  const saved = await writeFile(blob, filename);
  if (saved) fileSaved(filename);
  return saved;
}

async function writeDesktopChunks(blob: Blob, filename: string): Promise<boolean> {
  const id = await invokeDesktop<number | null>("save_begin", { filename: encodeURIComponent(filename), total: blob.size });
  if (id === null) return false;
  try {
    for (let offset = 0; offset < blob.size; offset += NATIVE_CHUNK_BYTES) {
      const block = blob.slice(offset, offset + NATIVE_CHUNK_BYTES);
      const bytes = new Uint8Array(await block.arrayBuffer());
      if (bytes.length !== Math.min(NATIVE_CHUNK_BYTES, blob.size - offset)) throw new Error("The source changed while saving.");
      await invokeDesktop<void>("save_append", bytes, {
        headers: { "x-save-id": String(id), "x-save-offset": String(offset) },
      });
    }
    await invokeDesktop<void>("save_finish", { id });
    return true;
  } catch (error) {
    await invokeDesktop<void>("save_cancel", { id }).catch(() => {});
    throw error instanceof Error ? error : new Error(String(error));
  }
}

async function writeFile(blob: Blob, filename: string): Promise<boolean> {
  if (isDesktopApp()) {
    if (blob.size > NATIVE_CHUNK_BYTES) return writeDesktopChunks(blob, filename);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return invokeDesktop<boolean>("save_file", bytes, { headers: { "x-etch-filename": encodeURIComponent(filename) } });
  }
  // Mobile browsers can lose user activation during rendering/encoding.
  // Offer a real download link and file-share action after preparation.
  if (usesTouchControls()) {
    const result = await new Promise<boolean | null>((resolve) => {
      const event = new CustomEvent("etch:file-ready", {
        cancelable: true, detail: { blob, filename, finish: resolve },
      });
      if (window.dispatchEvent(event)) resolve(null);
    });
    if (result !== null) return result;
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.target = "_blank";
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // Revoking right away can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}

/** Ask for a destination folder on Mac and return the filename actually saved. */
export async function saveVideoFile(blob: Blob, filename: string): Promise<string | null> {
  if (isDesktopApp()) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const name = await invokeDesktop<string | null>("save_video", bytes, { headers: { "x-etch-filename": encodeURIComponent(filename) } });
    if (name) fileSaved(name);
    return name;
  }
  return await saveFile(blob, filename) ? filename : null;
}

/** Tells the user something went wrong. A native alert sheet on desktop. */
export async function showError(message: string, title = "Silvergrain"): Promise<void> {
  if (isDesktopApp()) {
    await invokeDesktop<void>("show_message", { title, message, kind: "error" });
    return;
  }
  window.alert(message);
}

/** Asks the user to confirm an action. A native sheet on desktop. */
export async function askConfirm(message: string, options: { title?: string; confirmLabel?: string } = {}): Promise<boolean> {
  if (isDesktopApp()) {
    return invokeDesktop<boolean>("ask_confirm", { title: options.title ?? "Silvergrain", message, confirmLabel: options.confirmLabel ?? "OK" });
  }
  return window.confirm(message);
}

/** Desktop only: calls `handler` with the command id of each native menu item chosen. */
export async function onDesktopMenu(handler: (commandId: string) => void): Promise<() => void> {
  if (!isDesktopApp()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  return listen<string>("etch:menu", event => {
    // AppKit shortcuts bypass DOM key handlers and the dialog's inert background.
    if (!window.document?.querySelector("dialog[data-update-progress][open]")) handler(event.payload);
  });
}

const MIME_BY_EXTENSION: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

async function takeOpenedFiles(): Promise<File[]> {
  const opened = await invokeDesktop<{ path: string; name: string; size: number | null; identity: string | null }[]>("take_opened_files");
  const files: File[] = [];
  for (const { path, name, size, identity } of opened) {
    if (size == null || !identity) throw new Error("The file is no longer available. Open it again.");
    const extension = name.split(".").pop()?.toLowerCase() ?? "";
    const type = MIME_BY_EXTENSION[extension] ?? "";
    if (size <= NATIVE_CHUNK_BYTES) {
      const bytes = await invokeDesktop<ArrayBuffer>("read_opened_file", { path, identity, total: size });
      if (bytes.byteLength !== size) throw new Error("The file changed while opening.");
      files.push(new File([bytes], name, { type }));
      continue;
    }
    if (size > MAX_CONTAINER_BYTES && /^(silvergrain|etch|intaglio|slvr|etchlook|int)$/.test(extension))
      throw new Error("This project exceeds Silvergrain's 1 GB limit.");
    // Convert each response to immutable backing storage immediately. Never
    // retain the raw IPC buffers or flatten them into another giant array.
    const parts: Blob[] = [];
    for (let offset = 0; offset < size; offset += NATIVE_CHUNK_BYTES) {
      const length = Math.min(NATIVE_CHUNK_BYTES, size - offset);
      const bytes = await invokeDesktop<ArrayBuffer>("read_opened_chunk", { path, identity, offset, length, total: size });
      if (bytes.byteLength !== length) throw new Error("The file changed while opening.");
      parts.push(new Blob([bytes]));
    }
    files.push(new File(parts, name, { type }));
  }
  return files;
}

/**
 * Desktop only: calls `handler` with files macOS opened with Silvergrain (Finder
 * double-click, Open With, Dock drop), including any that arrived before the
 * editor loaded.
 */
export async function onDesktopOpenFiles(handler: (files: File[]) => void): Promise<() => void> {
  if (!isDesktopApp()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  const deliver = () => takeOpenedFiles()
    .then((files) => { if (files.length > 0) handler(files); })
    .catch((error) => void showError(error instanceof Error ? error.message : typeof error === "string" ? error : "Could not open that file."));
  const unlisten = await listen("etch:open-files", deliver);
  await deliver();
  return unlisten;
}

/**
 * Desktop only: shows the native Open panel for one kind of file. The chosen
 * file arrives through `onDesktopOpenFiles`, like a Finder double-click, so it
 * also lands in File → Open Recent. Resolves `false` if the user cancels.
 */
export async function pickDesktopFile(kind: "photo" | "project" | "look"): Promise<boolean> {
  return invokeDesktop<boolean>("pick_file", { kind });
}

// Keep Dock changes in order, including a read after closing and reopening Settings.
let iconQueue = Promise.resolve();
export function requestAppIcon(id?: string): Promise<string> {
  const result = iconQueue.then(() => id === undefined
    ? invokeDesktop<string>("current_app_icon")
    : invokeDesktop<string>("set_app_icon", { id }));
  iconQueue = result.then(() => {}, () => {});
  return result;
}

export async function syncInterfaceMenu(tactile: boolean): Promise<void> {
  if (!isDesktopApp()) return;
  try {
    await invokeDesktop<void>("interface_menu", { tactile });
  } catch {
    // Older desktop shells do not have the interface menu.
  }
}

/** A best-effort alignment tick. AppKit decides whether a capable trackpad is in use. */
export async function playAlignmentFeedback(): Promise<void> {
  if (!isDesktopApp()) return;
  try {
    await invokeDesktop<void>("control_detent");
  } catch {
    // Also safe in older desktop builds without this command.
  }
}

export interface UpdateProgress {
  phase: "downloading" | "verifying" | "installing" | "restarting" | "idle";
  version: string;
  received: number;
  total: number | null;
}

/** Subscribe before requesting a snapshot. Never replay a late snapshot over a live event. */
export async function onUpdateProgress(handler: (progress: UpdateProgress) => void): Promise<() => void> {
  if (!isDesktopApp()) return () => {};
  const { listen } = await import("@tauri-apps/api/event");
  let live = true;
  let eventReceived = false;
  const unlisten = await listen<UpdateProgress>("silvergrain:update-progress", event => {
    eventReceived = true;
    if (live) handler(event.payload);
  });
  void invokeDesktop<UpdateProgress>("update_progress").then(snapshot => {
    if (live && !eventReceived && snapshot) handler(snapshot);
  }).catch(() => {
    // An older shell can still send events even if the snapshot is unavailable.
  });
  return () => { live = false; unlisten(); };
}

export function cancelUpdateDownload(): Promise<null> {
  return invokeDesktop<null>("cancel_update_download");
}
