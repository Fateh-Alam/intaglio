import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const read = (file: string) => readFileSync(path.join(process.cwd(), file), "utf8");

describe("macOS menu bar", () => {
  it("only points at editor commands that exist", () => {
    const menu = read("src-tauri/src/menu.rs");
    const menuIds = [...menu.matchAll(/item\(app, "([a-z0-9-]+)"/g)].map((match) => match[1]);
    const commandSource = [
      "app/editor/hooks/useEditorState.tsx", "app/editor/shell/useShellCommands.ts", "app/editor/page.tsx",
    ].map(read).join("\n");
    const commandIds = new Set([...commandSource.matchAll(/id: "([a-z0-9-]+)"/g)].map((match) => match[1]));
    expect(menuIds).toContain("app-settings");
    expect(menuIds.length).toBeGreaterThan(20);
    expect(menuIds.filter((id) => !commandIds.has(id))).toEqual([]);
  });
});
