import { planOnDay } from "../../shared/memories";
import type { ItineraryItem } from "../../shared/types";

type Plan = Pick<ItineraryItem, "id" | "type" | "day" | "endDay" | "cancelled">;

/** Plans that started on an earlier day and are still going, per trip day. Cancelled plans leave the later days free. */
export function carriedPlans<T extends Plan>(plans: readonly T[], days: readonly string[]): Map<string, T[]> {
  const out = new Map<string, T[]>();
  const long = plans.filter((p) => !p.cancelled && p.endDay && p.endDay > p.day);
  for (const day of days) {
    const on = long.filter((p) => p.day !== day && planOnDay(p, day));
    if (on.length) out.set(day, on);
  }
  return out;
}

/** "empty" and "ongoing" cover runs of two or more days; everything else is a single "day". */
export type DayGroup = { kind: "day" | "empty" | "ongoing"; days: string[] };

/**
 * Keeps the overview scannable: runs of empty days collapse into one row, and so do runs where the only
 * thing on is the same long plan. Days with a stay, or where a plan finishes, keep their own card.
 */
export function groupDays(days: readonly string[], startsOn: { has(day: string): boolean }, carried: ReadonlyMap<string, readonly Plan[]>): DayGroup[] {
  const groups: (DayGroup & { key: string | null })[] = [];
  for (const day of days) {
    const on = carried.get(day) ?? [];
    let kind: DayGroup["kind"] = "day";
    if (!startsOn.has(day)) {
      if (!on.length) kind = "empty";
      else if (on.every((p) => p.type !== "stay" && p.endDay !== day)) kind = "ongoing";
    }
    const key = kind === "day" ? null : `${kind}:${on.map((p) => p.id).join()}`;
    const last = groups[groups.length - 1];
    if (key && last?.key === key) last.days.push(day);
    else groups.push({ kind, days: [day], key });
  }
  return groups.map((g) => ({ kind: g.days.length === 1 ? "day" : g.kind, days: g.days }));
}
