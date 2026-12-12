import { describe, expect, it } from "vitest";
import { parseTrip, parseEmail, parseRole, checkDateOrder } from "../worker/validate";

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
