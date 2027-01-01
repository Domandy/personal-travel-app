/**
 * Trip memories: photos, videos and notes from a day, optionally attached to
 * a plan. The helpers here are shared by the Worker and the app.
 */
import type { ItineraryType } from "./types";
import { planInParts, type TripPart } from "./parts";

export type MemoryKind = "photo" | "video" | "note";

export interface Memory {
  id: string;
  tripId: string;
  kind: MemoryKind;
  /** YYYY-MM-DD, trip local time. */
  day: string;
  /** HH:MM, trip local time, when known. */
  takenTime: string | null;
  itemId: string | null;
  /** Caption, or the note itself. */
  text: string | null;
  contentType: string | null;
  bytes: number | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
  hasThumb: boolean;
  createdBy: string;
  createdAt: string;
  /** Parts it's tagged with. Empty = follows its plan, or its day. */
  partIds: string[];
}

/** Largest file the Worker accepts in one upload (Workers request body limit is 100 MB). */
export const MAX_UPLOAD_BYTES = 95 * 1024 * 1024;

export const MEMORY_FILTERS = ["all", "activity", "food", "stay", "travel", "note"] as const;
export type MemoryFilter = (typeof MEMORY_FILTERS)[number];

export const MEMORY_FILTER_LABELS: Record<MemoryFilter, string> = {
  all: "All",
  activity: "Activities",
  food: "Food",
  stay: "Stays",
  travel: "Travel",
  note: "Notes",
};

/** Which filter chips a memory shows under (besides "all"). */
export function memoryFilters(m: Pick<Memory, "kind">, planType: ItineraryType | null | undefined): MemoryFilter[] {
  const out: MemoryFilter[] = [];
  if (planType && planType !== "note") out.push(planType);
  if (m.kind === "note" || planType === "note") out.push("note");
  return out;
}

/**
 * Whether a memory belongs to any of the parts. Its own tags win, then its
 * plan's tags; otherwise it goes by its day, like an untagged plan.
 */
export function memoryInParts(
  m: Pick<Memory, "day" | "partIds">,
  plan: { day: string; endDay: string | null; partIds: readonly string[] } | null | undefined,
  parts: readonly TripPart[],
): boolean {
  if (m.partIds.length) return planInParts({ day: m.day, endDay: null, partIds: m.partIds }, parts);
  if (plan?.partIds.length) return planInParts({ day: m.day, endDay: null, partIds: plan.partIds }, parts);
  return planInParts({ day: m.day, endDay: null, partIds: [] }, parts);
}

const toMinutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

export interface MatchablePlan {
  id: string;
  type: ItineraryType;
  day: string;
  startTime: string | null;
  endDay: string | null;
  endTime: string | null;
}

/**
 * Guesses which plan a photo taken at `day` `time` belongs to: the latest plan
 * that day that had started (allowing 15 minutes early) and hadn't long
 * finished. Plans without an end time count for up to four hours. Stays and
 * notes are never guessed, as they'd swallow everything. Returns null when
 * nothing fits, meaning "just the day".
 */
export function matchPlan(day: string, time: string | null, plans: readonly MatchablePlan[]): string | null {
  if (!time) return null;
  const t = toMinutes(time);
  const candidates = plans
    .filter((p) => p.day === day && p.startTime && p.type !== "stay" && p.type !== "note")
    .filter((p) => toMinutes(p.startTime!) <= t + 15)
    .sort((a, b) => toMinutes(b.startTime!) - toMinutes(a.startTime!));
  for (const p of candidates) {
    const start = toMinutes(p.startTime!);
    // A flight can land "before" it leaves, in local times; that end says nothing about this clock.
    const endsBefore = (p.endDay && p.endDay < day) || (p.endTime && toMinutes(p.endTime) < start);
    const end = p.endDay && p.endDay > day ? 24 * 60 : p.endTime && !endsBefore ? toMinutes(p.endTime) + 30 : start + 4 * 60;
    if (t <= end) return p.id;
    // The latest plan that started has finished; earlier ones finished too unless they overlap, so keep looking.
  }
  return null;
}

/** Whether a plan is on a day, including stays and trips that run through it. */
export const planOnDay = (p: { day: string; endDay: string | null }, day: string) => p.day === day || (!!p.endDay && p.day < day && p.endDay >= day);

/**
 * True when a memory's time is really when it was uploaded. Files that carry
 * no date of their own are filed under "now" (see takenAt in src/lib/media.ts),
 * so that time means nothing once they move to the day they belong on.
 */
export function timeIsUpload(m: Pick<Memory, "day" | "takenTime" | "createdAt">, timeZone: string | null): boolean {
  if (!m.takenTime) return false;
  const added = localDayTime(Date.parse(m.createdAt), timeZone);
  const gap = toMinutes(added.time) - toMinutes(m.takenTime);
  return added.day === m.day && gap >= 0 && gap <= 60;
}

/** Local day and HH:MM of an instant in a time zone (the trip's, or the device's when unknown). */
export function localDayTime(epochMs: number, timeZone?: string | null): { day: string; time: string } {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: timeZone || undefined,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(f.formatToParts(new Date(epochMs)).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/**
 * Reads DateTimeOriginal ("2026:12:23 05:41:07") from a JPEG's EXIF block.
 * Returns local day and time as the camera recorded them, or null.
 */
export function exifDateTime(buf: ArrayBuffer): { day: string; time: string } | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    const marker = v.getUint16(off);
    const size = v.getUint16(off + 2);
    if (marker === 0xffe1 && off + 10 <= v.byteLength && v.getUint32(off + 4) === 0x45786966) {
      return readTiff(v, off + 10, Math.min(v.byteLength, off + 2 + size));
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return null;
    off += 2 + size;
  }
  return null;
}

function readTiff(v: DataView, start: number, end: number): { day: string; time: string } | null {
  if (start + 8 > end) return null;
  const little = v.getUint16(start) === 0x4949;
  const u16 = (o: number) => v.getUint16(o, little);
  const u32 = (o: number) => v.getUint32(o, little);
  const ascii = (o: number, n: number) => {
    let s = "";
    for (let i = 0; i < n && o + i < end; i++) {
      const c = v.getUint8(o + i);
      if (!c) break;
      s += String.fromCharCode(c);
    }
    return s;
  };
  const findTag = (ifd: number, tag: number): number | null => {
    if (ifd + 2 > end) return null;
    const n = u16(ifd);
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (e + 12 > end) return null;
      if (u16(e) === tag) return e;
    }
    return null;
  };
  const ifd0 = start + u32(start + 4);
  const exifPtr = findTag(ifd0, 0x8769);
  let entry = exifPtr != null ? findTag(start + u32(exifPtr + 8), 0x9003) : null; // DateTimeOriginal
  entry ??= findTag(ifd0, 0x0132); // DateTime
  if (entry == null) return null;
  const s = ascii(start + u32(entry + 8), 19);
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2})/.exec(s);
  if (!m || m[1] === "0000") return null;
  return { day: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}
