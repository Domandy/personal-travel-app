import { describe, expect, it } from "vitest";
import { parseTrip, parseEmail, parseRole, checkDateOrder, resolveTravel, parsePackingItem } from "../worker/validate";

describe("trip validation", () => {
  it("requires a name on create but not on update", () => {
    expect(() => parseTrip({}, false)).toThrow("Give the trip a name");
    expect(parseTrip({ destination: "Rome" }, true)).toEqual({ destination: "Rome" });
  });

  it("rejects bad dates, zones and colours", () => {
    expect(() => parseTrip({ name: "x", startDate: "May 1" }, false)).toThrow(/date/);
    expect(() => parseTrip({ name: "x", timeZone: "Mars/Base" }, false)).toThrow(/Time zone/);
    expect(() => parseTrip({ name: "x", color: "neon" }, false)).toThrow(/colour/);
    expect(() => checkDateOrder("2027-05-02", "2027-05-01")).toThrow();
  });

  it("normalises emails and checks roles", () => {
    expect(parseEmail("  Friend@Example.COM ")).toBe("friend@example.com");
    expect(() => parseEmail("nope")).toThrow();
    expect(parseRole("follower")).toBe("follower");
    expect(() => parseRole("admin")).toThrow();
    expect(() => parseRole("owner", false)).toThrow();
  });
});

import { cleanDetails } from "../shared/travel";
import { toMinor, fromMinor } from "../shared/money";

describe("travel details", () => {
  it("keeps known fields, coerces numbers and drops hidden ones", () => {
    expect(cleanDetails("car", { source: "hire", hireCompany: "Europcar", distanceKm: "212.46", bogus: "x" })).toEqual({
      source: "hire",
      hireCompany: "Europcar",
      distanceKm: 212.5,
    });
    // vehicleId only applies to your own car
    expect(cleanDetails("car", { source: "hire", vehicleId: "abc" })).toEqual({ source: "hire" });
    expect(cleanDetails("car", { source: "own", vehicleId: "abc" })).toEqual({ source: "own", vehicleId: "abc" });
  });

  it("rejects bad values", () => {
    expect(() => cleanDetails("plane", { cabin: "cargo" })).toThrow();
    expect(() => cleanDetails("bike", { distanceKm: -3 })).toThrow();
  });

  it("stores money in minor units", () => {
    expect(toMinor(12.34, "EUR")).toBe(1234);
    expect(toMinor(1500, "JPY")).toBe(1500);
    expect(fromMinor(1234, "AUD")).toBe(12.34);
  });
});

import { parseExpenses } from "../worker/validate";

describe("plan costs", () => {
  it("parses several costs, skips blanks and stores cents", () => {
    expect(
      parseExpenses([
        { category: "fuel", amount: "82.40", currency: "EUR", paid: true },
        { category: "charging", label: "Enna", amount: 31, currency: "EUR" },
        { category: "tolls", amount: "", currency: "EUR" },
      ]),
    ).toEqual([
      { category: "fuel", label: null, amountMinor: 8240, currency: "EUR", paid: true },
      { category: "charging", label: "Enna", amountMinor: 3100, currency: "EUR", paid: false },
    ]);
  });
  it("rejects bad amounts and currencies", () => {
    expect(() => parseExpenses([{ category: "fuel", amount: -1, currency: "EUR" }])).toThrow();
    expect(() => parseExpenses([{ category: "fuel", amount: 1, currency: "euro" }])).toThrow();
  });
});

describe("stay details", () => {
  it("keeps accommodation fields and drops unknown ones", () => {
    expect(resolveTravel("stay", null, { kind: "holiday_park", room: "Cabin 4", guests: "2", phone: "03 5756 2000", flightNo: "QF1" })).toEqual({
      mode: null,
      details: { kind: "holiday_park", room: "Cabin 4", guests: 2, phone: "03 5756 2000" },
    });
  });
  it("rejects an unknown accommodation type", () => {
    expect(() => resolveTravel("stay", null, { kind: "castle" })).toThrow();
  });
  it("stores no details for an empty stay", () => {
    expect(resolveTravel("stay", null, {})).toEqual({ mode: null, details: null });
  });
});

describe("packing items", () => {
  it("accepts a to-buy flag", () => {
    expect(parsePackingItem({ name: "Sunscreen", toBuy: true }, false)).toEqual({ name: "Sunscreen", toBuy: true });
    expect(parsePackingItem({ toBuy: false }, true)).toEqual({ toBuy: false });
  });
});
