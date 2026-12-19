import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
const listeners = new Map<string, (event: { payload: unknown }) => void>();
const listen = vi.fn(async (name: string, callback: (event: { payload: unknown }) => void) => {
  listeners.set(name, callback);
  return () => listeners.delete(name);
});
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));

const { askConfirm, isDesktopApp, onDesktopMenu, onDesktopOpenFiles, onFileSaved, saveFile, showError } = await import("../../app/lib/platform");

describe("platform bridge in the desktop app", () => {
  beforeEach(() => {
    invoke.mockReset();
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("detects the desktop app", () => expect(isDesktopApp()).toBe(true));

  it("sends file bytes with an encoded suggested name, and reports a cancel", async () => {
    invoke.mockResolvedValueOnce(false);
    const saved = await saveFile(new Blob([new Uint8Array([1, 2, 3])]), "Café look.etchlook");
    expect(saved).toBe(false);
    const [command, body, options] = invoke.mock.calls[0];
    expect(command).toBe("save_file");
    expect(Array.from(body as Uint8Array)).toEqual([1, 2, 3]);
    expect(options).toEqual({ headers: { "x-etch-filename": "Caf%C3%A9%20look.etchlook" } });
  });

  it("streams acknowledged ranges and signals success only after a complete native commit", async () => {
    const input = new Blob([new Uint8Array(4 * 1024 * 1024), "end"]);
    const fullRead = vi.spyOn(input, "arrayBuffer");
    const saved = vi.fn();
    const stop = onFileSaved(saved);
    invoke.mockImplementation(async command => {
      expect(saved).not.toHaveBeenCalled();
      if (command === "save_begin") return 0;
    });
    try {
      expect(await saveFile(input, "Café.silvergrain")).toBe(true);
      expect(fullRead).not.toHaveBeenCalled();
      expect(invoke.mock.calls.map(([command]) => command)).toEqual(["save_begin", "save_append", "save_append", "save_finish"]);
      expect(invoke.mock.calls[0][1]).toEqual({ filename: "Caf%C3%A9.silvergrain", total: input.size });
      expect(invoke.mock.calls[1][1].byteLength).toBe(4 * 1024 * 1024);
      expect(invoke.mock.calls[2][2].headers).toEqual({ "x-save-id": "0", "x-save-offset": "4194304" });
      expect(new TextDecoder().decode(invoke.mock.calls[2][1])).toBe("end");
      expect(invoke.mock.calls[3][1]).toEqual({ id: 0 });
      expect(saved).toHaveBeenCalledExactlyOnceWith("Café.silvergrain");
    } finally { stop(); }
  });

  it("does not read a cancelled large save and aborts on native write failure", async () => {
    const input = new Blob([new Uint8Array(4 * 1024 * 1024 + 1)]);
    const slice = vi.spyOn(input, "slice");
    const saved = vi.fn();
    const stop = onFileSaved(saved);
    try {
      invoke.mockResolvedValueOnce(null);
      expect(await saveFile(input, "Cancelled.silvergrain")).toBe(false);
      expect(slice).not.toHaveBeenCalled();
      invoke.mockResolvedValueOnce(17).mockRejectedValueOnce("Disk full");
      await expect(saveFile(input, "Example.etch")).rejects.toThrow("Disk full");
      expect(invoke.mock.calls.map(([command]) => command)).toEqual(["save_begin", "save_begin", "save_append", "save_cancel"]);
      expect(invoke.mock.calls[3][1]).toEqual({ id: 17 });
      expect(slice).toHaveBeenCalledTimes(1);
      expect(saved).not.toHaveBeenCalled();
    } finally { stop(); }
  });

  it("shows errors and confirmations as native dialogs", async () => {
    invoke.mockResolvedValueOnce(undefined).mockResolvedValueOnce(true);
    await showError("Export failed.");
    expect(await askConfirm("Reload now?", { confirmLabel: "Reload" })).toBe(true);
    expect(invoke.mock.calls).toEqual([
      ["show_message", { title: "Silvergrain", message: "Export failed.", kind: "error" }, undefined],
      ["ask_confirm", { title: "Silvergrain", message: "Reload now?", confirmLabel: "Reload" }, undefined],
    ]);
  });
});

describe("desktop menu and Finder files", () => {
  beforeEach(() => {
    invoke.mockReset();
    listeners.clear();
    vi.stubGlobal("window", { __TAURI_INTERNALS__: {} });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("passes menu command ids to the editor", async () => {
    const chosen: string[] = [];
    const stop = await onDesktopMenu((id) => chosen.push(id));
    listeners.get("etch:menu")?.({ payload: "export-image" });
    expect(chosen).toEqual(["export-image"]);
    stop();
    expect(listeners.has("etch:menu")).toBe(false);
  });

  it("receives large Finder projects in bounded ranges without an archive-sized IPC buffer", async () => {
    const size = 4 * 1024 * 1024 + 3;
    const path = "/Photos/Legacy.intaglio";
    const identity = "dev:18446744073709551614:123456789";
    invoke.mockImplementation(async (command, args) => {
      if (command === "take_opened_files") return [{ path, name: "Legacy.intaglio", size, identity }];
      if (command === "read_opened_chunk") return new Uint8Array(args.length).fill(args.offset === 0 ? 75 : 80).buffer;
    });
    const received: File[] = [];
    await onDesktopOpenFiles(files => received.push(...files));
    expect(invoke.mock.calls.map(([command]) => command)).toEqual(["take_opened_files", "read_opened_chunk", "read_opened_chunk"]);
    expect(invoke.mock.calls[1][1]).toEqual({ path, identity, offset: 0, length: 4 * 1024 * 1024, total: size });
    expect(invoke.mock.calls[2][1]).toEqual({ path, identity, offset: 4 * 1024 * 1024, length: 3, total: size });
    expect(received[0].name).toBe("Legacy.intaglio");
    expect(received[0].size).toBe(size);
    expect(await received[0].slice(-4).text()).toBe("KPPP");
  });

  it("discards a partially read RAW file when the native identity changes", async () => {
    const size = 4 * 1024 * 1024 + 1;
    invoke.mockResolvedValueOnce([{ path: "/Photos/A.dng", name: "A.dng", size, identity: "raw-v1" }])
      .mockResolvedValueOnce(new ArrayBuffer(size - 1))
      .mockRejectedValueOnce("The file changed while opening. Open it again.");
    const handler = vi.fn();
    await onDesktopOpenFiles(handler);
    await vi.waitFor(() => expect(invoke.mock.calls[3]?.[0]).toBe("show_message"));
    expect(invoke.mock.calls[3][1].message).toContain("file changed");
    expect(handler).not.toHaveBeenCalled();
  });

  it("rejects projects over the format limit before asking the native bridge for bytes", async () => {
    invoke.mockResolvedValueOnce([{ path: "/TooLarge.silvergrain", name: "TooLarge.silvergrain", identity: "oversized", size: 1024 ** 3 + 1 }]);
    const handler = vi.fn();
    await onDesktopOpenFiles(handler);
    expect(handler).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(invoke.mock.calls.map(([command]) => command)).toEqual(["take_opened_files", "show_message"]));
    expect(invoke.mock.calls[1][1].message).toContain("1 GB");
  });

  it("delivers files queued before the editor loaded, with their image type", async () => {
    invoke.mockImplementation(async (command: string) => {
      if (command === "take_opened_files") return [{ path: "/Photos/IMG_1.JPG", name: "IMG_1.JPG", size: 2, identity: "photo-v1" }];
      if (command === "read_opened_file") return new Uint8Array([7, 8]).buffer;
    });
    const received: File[] = [];
    await onDesktopOpenFiles((files) => received.push(...files));
    expect(invoke).toHaveBeenCalledWith("read_opened_file", { path: "/Photos/IMG_1.JPG", total: 2, identity: "photo-v1" }, undefined);
    expect(received.map((file) => [file.name, file.type, file.size])).toEqual([["IMG_1.JPG", "image/jpeg", 2]]);
  });
});

describe("platform bridge on the web", () => {
  it("is not the desktop app when no Tauri bridge exists", () => expect(isDesktopApp()).toBe(false));
});
