/** Trip accent colours. Muted, slightly faded, like old travel posters. */
export const TRIP_COLORS = {
  sunset: { label: "Sunset", hex: "#E0623A" },
  ocean: { label: "Ocean", hex: "#2F6F8F" },
  olive: { label: "Olive", hex: "#6E7F3A" },
  mustard: { label: "Mustard", hex: "#D9A23B" },
  plum: { label: "Plum", hex: "#7A4B6E" },
  slate: { label: "Slate", hex: "#4A5560" },
} as const;

export type TripColor = keyof typeof TRIP_COLORS;
export const isTripColor = (v: unknown): v is TripColor => typeof v === "string" && v in TRIP_COLORS;
