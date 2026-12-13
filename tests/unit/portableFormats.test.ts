import { expect, test } from "vitest";
import {
  ARCHIVE_FILE_ACCEPT, FORMAT, RECIPE_FILE_ACCEPT, isArchiveFilename, isRecipeFilename,
} from "../../app/lib/brand";

test("new saves use Silvergrain filenames and retain the V2 container identity", () => {
  expect(FORMAT).toMatchObject({
    archiveExtension: "silvergrain",
    recipeExtension: "slvr",
    appId: "etch-darkroom",
    version: "2.0.0",
  });
});

test.each(["silvergrain", "etch", "intaglio"])("recognises .%s projects from the picker or Finder", (ext) => {
  expect(ARCHIVE_FILE_ACCEPT.split(",")).toContain("." + ext);
  const filename = "My.photo." + ext.toUpperCase();
  expect(isArchiveFilename(filename)).toBe(true);
  expect(isRecipeFilename(filename)).toBe(false);
  expect(isArchiveFilename(filename + ".jpg")).toBe(false);
});

test.each(["slvr", "etchlook", "int"])("recognises .%s recipes without treating them as projects", (ext) => {
  expect(RECIPE_FILE_ACCEPT.split(",")).toContain("." + ext);
  const filename = "Look." + ext.toUpperCase();
  expect(isRecipeFilename(filename)).toBe(true);
  expect(isArchiveFilename(filename)).toBe(false);
  expect(isRecipeFilename(filename + ".json")).toBe(false);
});
