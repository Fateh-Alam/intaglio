import type { TitleDocument } from "../editor/text/titleModel";

/** Original project fields, retained for reading older edits. */
export interface TextOverlaySettings {
  // Subtitle
  subtitleEnabled: boolean;
  subtitleText: string;
  subtitleStyle:
    | "blade_runner"
    | "interstellar"
    | "sicario"
    | "dune"
    | "arrival"
    | "revenant"
    | "oppenheimer"
    | "the_batman"
    | "joker"
    | "nineteen17"
    | "mad_max"
    | "her"
    | "matrix"
    | "fight_club"
    | "pulp_fiction"
    | "lost_in_translation"
    | "barbie"
    | "drive";

  // Date/Location
  dateEnabled: boolean;
  dateText: string;
  locationText: string;

  // Billing Block
  billingBlockEnabled: boolean;
  billingBlockText: string;

  // Positioning
  subtitleX: number;
  subtitleY: number;
  dateX: number;
  dateY: number;
  billingX: number;
  billingY: number;

  // Common
  fontSize: number;
  letterSpacing: number;
  lineHeight: number;
  opacity: number;
  textAlign: "left" | "center" | "right" | "justify";
  
  // Custom Shadow Physics
  shadowColor: string;
  shadowBlur: number;
  shadowDistance: number;

  // Custom Font & Typography
  customFontEnabled: boolean;
  customFontName: string;
  customFontWeight: string; // "100" to "900"
  customFontStyle: "normal" | "italic";
  customTextTransform: "none" | "uppercase" | "lowercase" | "capitalize";
  customFontVariant: "normal" | "small-caps";

  /** Layered titles and captions. When absent, the fields above are migrated on read. */
  titles?: TitleDocument;
}

export const DEFAULT_TEXT_OVERLAY: TextOverlaySettings = {
  subtitleEnabled: false,
  subtitleText: "",
  subtitleStyle: "blade_runner",
  dateEnabled: false,
  dateText: new Date()
    .toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    })
    .toUpperCase(),
  locationText: "",
  billingBlockEnabled: false,
  billingBlockText: "SILVERGRAIN STUDIO PRESENTS  ·  DIRECTED BY YOUR NAME\nPHOTOGRAPHY BY YOUR NAME  ·  GRADED IN SILVERGRAIN",
  subtitleX: 0,
  subtitleY: 30, // Percentage from bottom
  dateX: 0,
  dateY: 10,
  billingX: 0,
  billingY: 5,
  fontSize: 1,
  letterSpacing: 0,
  lineHeight: 1.2,
  opacity: 1,
  textAlign: "center",
  shadowColor: "rgba(0,0,0,0.8)",
  shadowBlur: 20,
  shadowDistance: 4,
  customFontEnabled: false,
  customFontName: "Inter",
  customFontWeight: "400",
  customFontStyle: "normal",
  customTextTransform: "none",
  customFontVariant: "normal",
};
