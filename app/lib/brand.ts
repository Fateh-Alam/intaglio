export const BRAND = {
  name: "Silvergrain",
  productName: "Silvergrain",
  descriptor: "The precision darkroom.",
  tagline: "Light, held in silver.",
  shortDescription:
    "A fast, private digital darkroom in your browser. Non-destructive editing, masks, a true 1:1 loupe, node grading, and portable projects.",
  domain: "https://silvergrain.fatehalam.com",
  author: "Silvergrain",
} as const;

export const LEGACY_WEB_ORIGIN = "https://etch.fatehalam.com";

export const FORMAT = {
  recipeExtension: "slvr",
  legacyRecipeExtensions: ["etchlook", "int"] as readonly string[],
  archiveExtension: "silvergrain",
  legacyArchiveExtensions: ["etch", "intaglio"] as readonly string[],
  recipeName: "Look Recipe",
  archiveName: "Silvergrain Project",
  appId: "etch-darkroom",
  legacyAppIds: ["intaglio-darkroom"] as readonly string[],
  version: "2.0.0",
  recipeMimeType: "application/x-etch-recipe",
  archiveMimeType: "application/x-etch-project",
  legacyRecipeMimeType: "application/x-intaglio-recipe",
  legacyArchiveMimeType: "application/x-intaglio-archive",
} as const;

export const isArchiveFilename = (name: string): boolean => {
  const lower = name.toLowerCase();
  return [FORMAT.archiveExtension, ...FORMAT.legacyArchiveExtensions].some((ext) =>
    lower.endsWith(`.${ext}`)
  );
};

export const isRecipeFilename = (name: string): boolean => {
  const lower = name.toLowerCase();
  return [FORMAT.recipeExtension, ...FORMAT.legacyRecipeExtensions].some((ext) =>
    lower.endsWith(`.${ext}`)
  );
};

export const ARCHIVE_FILE_ACCEPT = [
  `.${FORMAT.archiveExtension}`,
  ...FORMAT.legacyArchiveExtensions.map((ext) => `.${ext}`),
  FORMAT.archiveMimeType,
  FORMAT.legacyArchiveMimeType,
].join(",");

export const RECIPE_FILE_ACCEPT = [
  `.${FORMAT.recipeExtension}`,
  ...FORMAT.legacyRecipeExtensions.map((ext) => `.${ext}`),
  FORMAT.recipeMimeType,
  FORMAT.legacyRecipeMimeType,
].join(",");

// Kept on existing key names so returning users keep favorites and imported looks.
export const STORAGE_KEYS = {
  presetPreview: "intaglio_preset_preview",
  presetFavorites: "intaglio_preset_favorites",
  importedPresets: "intaglio_imported_presets",
  tutorialsSeen: "intaglio_tutorials_seen",
} as const;

export const ROUTE_LABELS = {
  home: "Studio",
  editor: "Darkroom",
  presets: "Collections",
  changelog: "Journal",
} as const;
