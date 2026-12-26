/**
 * Trip parts ("subtrips"). One rule applies to everything that can be tagged
 * with parts: no tags means the whole trip, tags mean only those parts.
 * Itinerary plans are the one exception that also go by date: an untagged plan
 * belongs to every part whose dates it touches.
 */

/** What can be tagged with parts. Add new features here. */
export const PART_SUBJECTS = ["itinerary", "packing", "member", "memory", "job", "cost"] as const;
export type PartSubject = (typeof PART_SUBJECTS)[number];

export interface TripPart {
  id: string;
  tripId: string;
  name: string;
  /** YYYY-MM-DD, inclusive. */
  startDate: string;
  endDate: string;
  color: string;
}

/**
 * Parts someone can see. null means the whole trip; a list means only those
 * part ids (people invited to just some parts).
 */
export type PartScope = string[] | null;

/** True when something with these tags belongs in any of the given parts. */
export function taggedFor(tags: readonly string[], partIds: readonly string[]): boolean {
  return tags.length === 0 || tags.some((t) => partIds.includes(t));
}

/** True when the dates [start, end] touch the part's dates. */
export function overlapsPart(start: string, end: string | null | undefined, part: Pick<TripPart, "startDate" | "endDate">): boolean {
  const last = end && end > start ? end : start;
  return start <= part.endDate && last >= part.startDate;
}

/**
 * Whether a plan belongs in any of the given parts. Tagged plans follow their
 * tags; untagged plans follow their dates.
 */
export function planInParts(
  plan: { day: string; endDay: string | null; partIds: readonly string[] },
  parts: readonly TripPart[],
): boolean {
  if (plan.partIds.length) return plan.partIds.some((id) => parts.some((p) => p.id === id));
  return parts.some((p) => overlapsPart(plan.day, plan.endDay, p));
}

/** First and last day covered by some parts, or nulls when there are none. */
export function partsSpan(parts: readonly Pick<TripPart, "startDate" | "endDate">[]): { startDate: string | null; endDate: string | null } {
  if (!parts.length) return { startDate: null, endDate: null };
  return {
    startDate: parts.reduce((m, p) => (p.startDate < m ? p.startDate : m), parts[0].startDate),
    endDate: parts.reduce((m, p) => (p.endDate > m ? p.endDate : m), parts[0].endDate),
  };
}

/** Parts in date order, then by name. */
export function sortParts<T extends Pick<TripPart, "startDate" | "endDate" | "name">>(parts: T[]): T[] {
  return [...parts].sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate) || a.name.localeCompare(b.name));
}

/**
 * When someone who can only see some parts changes an item's tags, tags for
 * parts they can't see are kept. Returns the tags to store.
 */
export function mergeTags(existing: readonly string[], requested: readonly string[], scope: PartScope): string[] {
  if (scope === null) return [...new Set(requested)];
  const hidden = existing.filter((t) => !scope.includes(t));
  return [...new Set([...hidden, ...requested])];
}
