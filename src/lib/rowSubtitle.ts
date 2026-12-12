import type { ItineraryItem } from "../../shared/types";

/** "58 Highfield Lane, Jindera NSW 2642, Australia" → ["58 Highfield Lane", "Jindera", "Australia"]. */
const placeParts = (place: string) =>
  place
    .split(",")
    .map((p) => p.replace(/\s+(?:[A-Z]{2,3}\s*)?\d{4}$/, "").replace(/\s+(?:NSW|VIC|QLD|SA|WA|TAS|NT|ACT)$/, "").trim())
    .filter(Boolean);

/** The name a person would say: the first part, or the town when the first part is a street address. */
function shortPlace(place: string | null | undefined) {
  if (!place) return null;
  const parts = placeParts(place);
  return (/^\d/.test(parts[0] ?? "") && parts[1] ? parts[1] : parts[0]) ?? null;
}

/**
 * One short line for the overview, only when it adds something the title doesn't say:
 * place names without street, state or country, and nothing at all when the title already names them.
 */
export function rowSubtitle(item: Pick<ItineraryItem, "title" | "mode" | "fromPlace" | "toPlace" | "location">) {
  const title = item.title.toLowerCase();
  const inTitle = (place: string | null) => !place || placeParts(place).some((p) => title.includes(p.toLowerCase()));
  if (item.mode && (item.fromPlace || item.toPlace)) {
    if (inTitle(item.fromPlace) && inTitle(item.toPlace)) return null;
    const from = shortPlace(item.fromPlace);
    const to = shortPlace(item.toPlace);
    return `${from ?? "?"} → ${to ?? "?"}`;
  }
  return item.location && !inTitle(item.location) ? shortPlace(item.location) : null;
}
