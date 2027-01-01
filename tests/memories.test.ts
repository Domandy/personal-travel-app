import { describe, expect, it } from "vitest";
import { exifDateTime, localDayTime, matchPlan, memoryFilters, memoryInParts, planOnDay, timeIsUpload, type MatchablePlan } from "../shared/memories";
import type { TripPart } from "../shared/parts";
import { parseMemory } from "../worker/validate";

const plan = (id: string, startTime: string | null, extra: Partial<MatchablePlan> = {}): MatchablePlan => ({
  id,
  type: "activity",
  day: "2026-12-23",
  startTime,
  endDay: null,
  endTime: null,
  ...extra,
});

describe("matching photos to plans", () => {
  const plans = [
    plan("sunrise", "05:30", { endTime: "07:00" }),
    plan("brunch", "10:00", { type: "food" }),
    plan("cottage", "15:00", { type: "stay", endDay: "2026-12-26" }),
    plan("flight", "22:00", { type: "travel", endDay: "2026-12-24", endTime: "06:00" }),
    plan("tomorrow", "09:00", { day: "2026-12-24" }),
    plan("untimed", null),
  ];
  it("picks the plan happening at that time", () => {
    expect(matchPlan("2026-12-23", "05:41", plans)).toBe("sunrise");
    expect(matchPlan("2026-12-23", "10:12", plans)).toBe("brunch");
  });
  it("allows a little early, and a little after the end", () => {
    expect(matchPlan("2026-12-23", "05:20", plans)).toBe("sunrise");
    expect(matchPlan("2026-12-23", "07:25", plans)).toBe("sunrise");
    expect(matchPlan("2026-12-23", "07:45", plans)).toBeNull();
  });
  it("gives plans without an end four hours", () => {
    expect(matchPlan("2026-12-23", "13:59", plans)).toBe("brunch");
    expect(matchPlan("2026-12-23", "14:30", plans)).toBeNull();
  });
  it("never guesses stays or notes, and runs overnight travel to midnight", () => {
    expect(matchPlan("2026-12-23", "16:00", plans)).toBeNull();
    expect(matchPlan("2026-12-23", "23:30", plans)).toBe("flight");
  });
  it("needs a time and the same day", () => {
    expect(matchPlan("2026-12-23", null, plans)).toBeNull();
    expect(matchPlan("2026-12-24", "09:30", plans)).toBe("tomorrow");
  });
  it("treats a flight landing earlier in local time as having no known end", () => {
    const vegas = [plan("vegas", "11:10", { type: "travel", endTime: "09:30" })];
    expect(matchPlan("2026-12-23", "12:00", vegas)).toBe("vegas");
    expect(matchPlan("2026-12-23", "15:30", vegas)).toBeNull();
  });
  it("finds an earlier long plan when a later short one has finished", () => {
    const overlap = [plan("hike", "08:00", { endTime: "16:00" }), plan("coffee", "09:00", { endTime: "09:20" })];
    expect(matchPlan("2026-12-23", "11:00", overlap)).toBe("hike");
  });
});

describe("memory filters and parts", () => {
  it("files memories under their plan's type, and notes under Notes", () => {
    expect(memoryFilters({ kind: "photo" }, "food")).toEqual(["food"]);
    expect(memoryFilters({ kind: "note" }, "stay")).toEqual(["stay", "note"]);
    expect(memoryFilters({ kind: "photo" }, null)).toEqual([]);
    expect(memoryFilters({ kind: "photo" }, "note")).toEqual(["note"]);
  });

  const part = (id: string, s: string, e: string): TripPart => ({ id, tripId: "t", name: id, startDate: s, endDate: e, color: "leaf" });
  const family = part("family", "2026-12-21", "2026-12-26");
  const ride = part("ride", "2026-12-26", "2026-12-31");
  it("follows its own tags, then its plan's, then its day", () => {
    expect(memoryInParts({ day: "2026-12-26", partIds: ["ride"] }, null, [family])).toBe(false);
    expect(memoryInParts({ day: "2026-12-26", partIds: [] }, { day: "2026-12-26", endDay: null, partIds: ["family"] }, [ride])).toBe(false);
    expect(memoryInParts({ day: "2026-12-26", partIds: [] }, null, [ride])).toBe(true);
    expect(memoryInParts({ day: "2026-12-23", partIds: [] }, null, [ride])).toBe(false);
  });
});

/** A minimal JPEG: SOI, APP1 Exif with IFD0 -> Exif IFD -> DateTimeOriginal. */
function jpegWithExif(date: string, little = true): ArrayBuffer {
  const tiff: number[] = [];
  const u16 = (n: number) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]);
  const u32 = (n: number) => (little ? [n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24] : [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  tiff.push(...(little ? [0x49, 0x49] : [0x4d, 0x4d]), ...u16(42), ...u32(8));
  // IFD0 at 8: one entry (ExifIFD pointer) -> 26
  tiff.push(...u16(1), ...u16(0x8769), ...u16(4), ...u32(1), ...u32(26), ...u32(0));
  // Exif IFD at 26: one entry DateTimeOriginal, ascii, 20 bytes at 44
  tiff.push(...u16(1), ...u16(0x9003), ...u16(2), ...u32(20), ...u32(44), ...u32(0));
  tiff.push(...[...date].map((c) => c.charCodeAt(0)), 0);
  const app1 = [0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff];
  const size = app1.length + 2;
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe1, size >> 8, size & 255, ...app1, 0xff, 0xd9]).buffer;
}

describe("reading when a photo was taken", () => {
  it("reads DateTimeOriginal in either byte order", () => {
    expect(exifDateTime(jpegWithExif("2026:12:23 05:41:07"))).toEqual({ day: "2026-12-23", time: "05:41" });
    expect(exifDateTime(jpegWithExif("2026:12:23 05:41:07", false))).toEqual({ day: "2026-12-23", time: "05:41" });
  });
  it("returns null for other files", () => {
    expect(exifDateTime(new Uint8Array([1, 2, 3, 4]).buffer)).toBeNull();
    expect(exifDateTime(jpegWithExif("0000:00:00 00:00:00"))).toBeNull();
  });
  it("converts file times into the trip's time zone", () => {
    // 2026-12-22 19:00 UTC is 6am on the 23rd in Hobart (UTC+11).
    expect(localDayTime(Date.UTC(2026, 11, 22, 19, 0), "Australia/Hobart")).toEqual({ day: "2026-12-23", time: "06:00" });
  });
});

describe("moving a memory to another day", () => {
  it("knows which plans are on a day", () => {
    const stay = { day: "2026-12-23", endDay: "2026-12-26" };
    expect(planOnDay(stay, "2026-12-23")).toBe(true);
    expect(planOnDay(stay, "2026-12-26")).toBe(true);
    expect(planOnDay(stay, "2026-12-27")).toBe(false);
    expect(planOnDay({ day: "2026-12-23", endDay: null }, "2026-12-24")).toBe(false);
  });
  it("spots a time that is really the upload time", () => {
    // 03:58 UTC is 14:58 in Sydney (UTC+11).
    const m = { day: "2027-01-01", takenTime: "14:56", createdAt: "2027-01-01T03:58:00.000Z" };
    expect(timeIsUpload(m, "Australia/Sydney")).toBe(true);
    expect(timeIsUpload({ ...m, takenTime: "10:57" }, "Australia/Sydney")).toBe(false);
    expect(timeIsUpload({ ...m, day: "2026-12-25" }, "Australia/Sydney")).toBe(false);
    expect(timeIsUpload({ ...m, takenTime: null }, "Australia/Sydney")).toBe(false);
  });
});

describe("validating memories", () => {
  it("accepts photos, videos and notes", () => {
    expect(parseMemory({ kind: "photo", day: "2026-12-23", contentType: "image/jpeg", takenTime: "05:41" }, false)).toMatchObject({ kind: "photo", takenTime: "05:41" });
    expect(parseMemory({ kind: "note", day: "2026-12-23", text: " Great day " }, false)).toMatchObject({ text: "Great day" });
  });
  it("rejects mismatched files, empty notes and bad times", () => {
    expect(() => parseMemory({ kind: "photo", day: "2026-12-23", contentType: "video/mp4" }, false)).toThrow();
    expect(() => parseMemory({ kind: "note", day: "2026-12-23", text: "" }, false)).toThrow();
    expect(() => parseMemory({ kind: "photo", day: "2026-12-23", contentType: "image/jpeg", takenTime: "25:00" }, false)).toThrow();
    expect(() => parseMemory({ kind: "photo", contentType: "image/jpeg" }, false)).toThrow();
  });
  it("only lets edits change day, time, plan and text", () => {
    expect(parseMemory({ text: "New caption", contentType: "image/png", kind: "video" }, true, "photo")).toEqual({ text: "New caption" });
    expect(() => parseMemory({ text: "" }, true, "note")).toThrow();
  });
});
