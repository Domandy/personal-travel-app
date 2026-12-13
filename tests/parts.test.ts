import { describe, expect, it } from "vitest";
import { mergeTags, overlapsPart, partsSpan, planInParts, sortParts, taggedFor, type TripPart } from "../shared/parts";
import { parsePart, parsePartIds, checkPartDates } from "../worker/validate";

const part = (id: string, startDate: string, endDate: string): TripPart => ({ id, tripId: "t", name: id, startDate, endDate, color: "leaf" });
const family = part("family", "2026-12-22", "2026-12-26");
const ride = part("ride", "2026-12-26", "2026-12-30");

describe("trip parts", () => {
  it("treats untagged things as the whole trip", () => {
    expect(taggedFor([], ["ride"])).toBe(true);
    expect(taggedFor(["ride"], ["ride"])).toBe(true);
    expect(taggedFor(["ride"], ["family"])).toBe(false);
    expect(taggedFor(["ride", "family"], ["family"])).toBe(true);
  });

  it("puts untagged plans in parts by date, including overlaps", () => {
    expect(planInParts({ day: "2026-12-24", endDay: null, partIds: [] }, [family])).toBe(true);
    expect(planInParts({ day: "2026-12-24", endDay: null, partIds: [] }, [ride])).toBe(false);
    // A shared day belongs to both.
    expect(planInParts({ day: "2026-12-26", endDay: null, partIds: [] }, [family])).toBe(true);
    expect(planInParts({ day: "2026-12-26", endDay: null, partIds: [] }, [ride])).toBe(true);
    // A stay that runs into a part.
    expect(planInParts({ day: "2026-12-20", endDay: "2026-12-23", partIds: [] }, [family])).toBe(true);
    // Before every part.
    expect(planInParts({ day: "2026-12-01", endDay: null, partIds: [] }, [family, ride])).toBe(false);
  });

  it("lets tags override dates", () => {
    expect(planInParts({ day: "2026-12-26", endDay: null, partIds: ["ride"] }, [family])).toBe(false);
    expect(planInParts({ day: "2026-12-01", endDay: null, partIds: ["ride"] }, [ride])).toBe(true);
  });

  it("spans and sorts parts", () => {
    expect(partsSpan([ride, family])).toEqual({ startDate: "2026-12-22", endDate: "2026-12-30" });
    expect(partsSpan([])).toEqual({ startDate: null, endDate: null });
    expect(sortParts([ride, family]).map((p) => p.id)).toEqual(["family", "ride"]);
    expect(overlapsPart("2026-12-31", null, ride)).toBe(false);
  });

  it("keeps tags for parts someone can't see when they change tags", () => {
    expect(mergeTags(["family", "ride"], [], ["ride"])).toEqual(["family"]);
    expect(mergeTags(["family"], ["ride"], ["ride"])).toEqual(["family", "ride"]);
    expect(mergeTags(["family"], ["ride"], null)).toEqual(["ride"]);
  });

  it("validates parts", () => {
    expect(() => parsePart({}, false)).toThrow(/name/);
    expect(() => parsePart({ name: "Ride" }, false)).toThrow(/start date/);
    expect(parsePart({ name: " Ride ", startDate: "2026-12-26", endDate: "2026-12-30", color: "leaf" }, false)).toEqual({
      name: "Ride",
      startDate: "2026-12-26",
      endDate: "2026-12-30",
      color: "leaf",
    });
    expect(() => parsePart({ color: "neon" }, true)).toThrow(/colour/);
    expect(() => checkPartDates("2026-12-30", "2026-12-26")).toThrow();
    expect(parsePartIds(["a", "a"], ["a", "b"])).toEqual(["a"]);
    expect(parsePartIds(undefined, ["a"])).toEqual([]);
    expect(() => parsePartIds(["c"], ["a"])).toThrow(/Unknown/);
    expect(() => parsePartIds("a", ["a"])).toThrow();
  });
});
