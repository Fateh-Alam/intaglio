import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BRAND } from "../../app/lib/brand";
import { COLOPHON, isColophonQuery } from "../../app/lib/colophon";

describe("public colophon", () => {
  it("recognizes the product lookup without taking over ordinary searches", () => {
    expect(isColophonQuery(" Colophon ")).toBe(true);
    expect(isColophonQuery("ABOUT SILVERGRAIN")).toBe(true);
    expect(isColophonQuery("film")).toBe(false);
    expect(isColophonQuery("colophon print")).toBe(false);
  });

  it("publishes only the product attribution and type credits in the text edition", () => {
    const credits = readFileSync(resolve(process.cwd(), "public/humans.txt"), "utf8");
    expect(credits.trim()).toBe(`${BRAND.name}\n${BRAND.descriptor}\n\nSet in ${COLOPHON.typography}.`);
    expect(COLOPHON.description).toBe(BRAND.shortDescription);
  });
});
