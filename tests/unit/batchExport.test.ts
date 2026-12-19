import { describe, expect, it } from "vitest";
import { allocateBatchFilename, createFileZip, safeFileStem } from "../../app/lib/batchExport";

describe("batch export naming", () => {
  it("normalizes unsafe source names", () => expect(safeFileStem("../My Photo (Final).CR3")).toBe("my-photo-final"));
  it("allocates deterministic collision-safe names", () => {
    const used = new Set<string>();
    expect(allocateBatchFilename("frame.CR3", "jpg", used)).toBe("frame.jpg");
    expect(allocateBatchFilename("FRAME.NEF", "jpg", used)).toBe("frame-2.jpg");
    expect(allocateBatchFilename("frame.png", "jpg", used)).toBe("frame-3.jpg");
  });
});

it("leaves room for a suffix on a long camera filename", () => {
  const used = new Set<string>();
  const name = "X".repeat(248) + ".CR3";
  expect(allocateBatchFilename(name, "jpg", used).length).toBeLessThan(255);
  expect(allocateBatchFilename(name, "jpg", used)).toMatch(/-2\.jpg$/);
});

it("stops a classic ZIP overflow before reading photos", async () => {
  const enormous = { size: 2 ** 32 - 50 } as Blob;
  await expect(createFileZip(new Map([["large.jpg", enormous]]))).rejects.toThrow(/4 GB/);
});

it("cancels a ZIP while an item is being read", async () => {
  const cancel = new AbortController();
  const first = new Blob(["first"]);
  const second = new Blob(["second"]);
  first.stream = () => {
    cancel.abort();
    return new Blob(["first"]).stream();
  };
  const files = new Map([["one.jpg", first], ["two.jpg", second]]);
  await expect(createFileZip(files, cancel.signal)).rejects.toMatchObject({ name: "AbortError" });
});
