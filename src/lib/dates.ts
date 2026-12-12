/** All trip dates are plain YYYY-MM-DD strings in the trip's local time. Parse at noon UTC to dodge DST edges. */
export const parseDay = (d: string) => new Date(`${d}T12:00:00Z`);

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86_400_000);
}

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, { timeZone: "UTC", ...opts });

export const formatDay = (d: string) => fmt({ day: "numeric", month: "short" }).format(parseDay(d));
export const formatDayLong = (d: string) =>
  fmt({ weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(parseDay(d));

export function formatRange(start: string | null, end: string | null): string {
  if (!start && !end) return "Dates to be decided";
  if (start && !end) return `From ${formatDayLong(start)}`;
  if (!start && end) return `Until ${formatDayLong(end!)}`;
  const s = parseDay(start!);
  const e = parseDay(end!);
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear();
  const left = fmt({ day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(s);
  return `${left} – ${fmt({ day: "numeric", month: "short", year: "numeric" }).format(e)}`;
}

export type TripPhase = "upcoming" | "now" | "past" | "undated";

export function tripPhase(start: string | null, end: string | null, today = todayIso()): TripPhase {
  if (!start) return "undated";
  const last = end ?? start;
  if (today < start) return "upcoming";
  if (today > last) return "past";
  return "now";
}

/** Short status line, e.g. "In 23 days", "Day 3 of 10", "Ended 2 months ago". */
export function tripCountdown(start: string | null, end: string | null, today = todayIso()): string | null {
  const phase = tripPhase(start, end, today);
  if (phase === "undated") return null;
  if (phase === "upcoming") {
    const n = daysBetween(today, start!);
    return n === 1 ? "Tomorrow" : `In ${n} days`;
  }
  if (phase === "now") {
    const total = daysBetween(start!, end ?? start!) + 1;
    return `Day ${daysBetween(start!, today) + 1} of ${total}`;
  }
  const ago = daysBetween(end ?? start!, today);
  if (ago < 30) return `Ended ${ago} day${ago === 1 ? "" : "s"} ago`;
  const months = Math.round(ago / 30);
  if (months < 12) return `Ended ${months} month${months === 1 ? "" : "s"} ago`;
  const years = Math.round(ago / 365);
  return `Ended ${years} year${years === 1 ? "" : "s"} ago`;
}

export function tripLength(start: string | null, end: string | null): number | null {
  if (!start || !end) return null;
  return daysBetween(start, end) + 1;
}

export function addDays(d: string, n: number): string {
  const date = parseDay(d);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** Every day of the trip, plus any days outside it that have plans. */
export function tripDays(start: string | null, end: string | null, extra: string[] = []): string[] {
  const days = new Set(extra);
  if (start) {
    const last = end ?? start;
    for (let d = start; d <= last && days.size < 400; d = addDays(d, 1)) days.add(d);
  }
  return [...days].sort();
}

export const formatWeekday = (d: string) => fmt({ weekday: "long" }).format(parseDay(d));
export const formatDayMonth = (d: string) => fmt({ day: "numeric", month: "long" }).format(parseDay(d));

/** "14:30" -> "2:30 pm" or "14:30", following the device's preference. */
export function formatTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  );
}

/** Day number within the trip, or null when the day is outside it. */
export function dayNumber(day: string, start: string | null, end: string | null): number | null {
  if (!start || day < start || (end && day > end)) return null;
  return daysBetween(start, day) + 1;
}
