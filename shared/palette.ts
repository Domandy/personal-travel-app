/**
 * Trip colours for the "Sunny Sketchbook" design. Each one tints a trip's
 * card and its landscape scene. Greens, oranges and pale yellow lead; lilac
 * is used sparingly.
 */
export interface TripColorDef {
  label: string;
  /** Swatch / accent. */
  hex: string;
  /** Card band behind the trip name, and the text colour on it. */
  band: string;
  ink: string;
  /** Scene layers, back to front. */
  sky: string;
  far: string;
  near: string;
  deep: string;
  sun: string;
}

export const TRIP_COLORS = {
  leaf: { label: "Leaf", hex: "#7FB77E", band: "#5C9A63", ink: "#FFFFFF", sky: "#D7EED2", far: "#A9D6A3", near: "#7FB77E", deep: "#5C9A63", sun: "#FFF3C4" },
  apricot: { label: "Apricot", hex: "#FFC08F", band: "#FFC08F", ink: "#3F2A1A", sky: "#FFE3CF", far: "#FFC08F", near: "#F7A06A", deep: "#E9814B", sun: "#FFF3C4" },
  butter: { label: "Butter", hex: "#F5C45E", band: "#FFF0B3", ink: "#5C4300", sky: "#FFF6D1", far: "#FFE58F", near: "#F5C45E", deep: "#E0A93A", sun: "#FF9F5A" },
  lilac: { label: "Lilac", hex: "#B4A9F0", band: "#E4DEFF", ink: "#3B3170", sky: "#EEEAFF", far: "#D3CBFA", near: "#B4A9F0", deep: "#9C90E6", sun: "#FFB27A" },
} as const satisfies Record<string, TripColorDef>;

export type TripColor = keyof typeof TRIP_COLORS;

/** Colours from the original retro palette, still stored on older trips. */
const LEGACY_COLORS: Record<string, TripColor> = {
  sunset: "apricot",
  ocean: "lilac",
  olive: "leaf",
  mustard: "butter",
  plum: "lilac",
  slate: "leaf",
};

export const DEFAULT_TRIP_COLOR: TripColor = "apricot";

export const isTripColor = (v: unknown): v is string => typeof v === "string" && (v in TRIP_COLORS || v in LEGACY_COLORS);

/** Resolves any stored colour (current or legacy) to a current palette key. */
export function tripColorKey(v: string | null | undefined): TripColor {
  if (v && v in TRIP_COLORS) return v as TripColor;
  if (v && v in LEGACY_COLORS) return LEGACY_COLORS[v];
  return DEFAULT_TRIP_COLOR;
}

export const tripColor = (v: string | null | undefined): TripColorDef => TRIP_COLORS[tripColorKey(v)];
