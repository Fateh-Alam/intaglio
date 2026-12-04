import { describe, expect, it } from "vitest";
import { decodeRawFile, isRawFile, STILL_FILE_ACCEPT } from "../../app/lib/rawDecoder";

describe("RAW-free edition", () => {
  it("advertises only JPEG, PNG, and WebP", () => {
    expect(STILL_FILE_ACCEPT.split(",")).toEqual(["image/jpeg", "image/png", "image/webp"]);
  });
  it("recognizes RAW drops and rejects them without decoding", async () => {
    const file = new File([], "fixture.CR2");
    expect(isRawFile(file)).toBe(true);
    expect(isRawFile(new File([], "fixture.jpg", { type: "image/jpeg" }))).toBe(false);
    await expect(decodeRawFile(file)).rejects.toMatchObject({ code: "unsupported", message: expect.stringContaining("JPEG, PNG, or WebP") });
  });
});
