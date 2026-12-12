/**
 * Best-guess town for a place, used in auto titles ("Canberra to Jindera").
 * Prefers the town the maps provider gave us; otherwise reads it from the address text.
 */
export function townOf(text: string, town?: string | null): string {
  if (town?.trim()) return town.trim();
  const parts = text.split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return "";
  // "76 Jervois St, Deakin ACT 2600, Australia": skip the street part.
  const startsWithNumber = /^(unit\s+)?\d/i.test(parts[0]);
  const candidate = startsWithNumber && parts.length > 1 ? parts[1] : parts[0];
  const m = candidate.match(/^(.*?)\s+(ACT|NSW|VIC|QLD|SA|WA|TAS|NT)\b/);
  if (m) return m[2] === "ACT" ? "Canberra" : m[1];
  return candidate.replace(/\s+\d{4,}$/, "");
}

/** Town from Google address components. Canberra suburbs come back as their own locality. */
export function townFromComponents(components: { longText?: string; types?: string[] }[] | undefined): string | null {
  if (!components?.length) return null;
  const find = (t: string) => components.find((c) => c.types?.includes(t))?.longText ?? null;
  const state = components.find((c) => c.types?.includes("administrative_area_level_1"));
  const country = components.find((c) => c.types?.includes("country"));
  if (country && /australia/i.test(country.longText ?? "") && state && /capital territory/i.test(state.longText ?? "")) return "Canberra";
  return find("locality") ?? find("postal_town") ?? find("administrative_area_level_2");
}
