import { invoke } from "@tauri-apps/api/core";

export const beginExport = () => invoke<number | null>("batch_export_begin");
export function saveExport(id: number, name: string, bytes: ArrayBuffer) {
  return invoke<string>("batch_export_write", bytes, {
    headers: { "x-etch-export": String(id), "x-etch-filename": encodeURIComponent(name) },
  });
}
export const endExport = (id: number) => invoke<void>("batch_export_end", { id });
