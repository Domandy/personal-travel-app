import { describe, expect, it } from "vitest";
import { tripCountdown, tripPhase, tripLength, daysBetween } from "../src/lib/dates";

describe("trip dates", () => {
  it("works out the phase of a trip", () => {
    expect(tripPhase("2027-05-01", "2027-05-12", "2027-04-01")).toBe("upcoming");
    expect(tripPhase("2027-05-01", "2027-05-12", "2027-05-01")).toBe("now");
    expect(tripPhase("2027-05-01", "2027-05-12", "2027-05-12")).toBe("now");
    expect(tripPhase("2027-05-01", "2027-05-12", "2027-05-13")).toBe("past");
    expect(tripPhase(null, null, "2027-05-13")).toBe("undated");
  });

  it("counts down and counts days", () => {
    expect(tripCountdown("2027-05-01", "2027-05-12", "2027-04-30")).toBe("Tomorrow");
    expect(tripCountdown("2027-05-01", "2027-05-12", "2027-04-01")).toBe("In 30 days");
    expect(tripCountdown("2027-05-01", "2027-05-12", "2027-05-03")).toBe("Day 3 of 12");
    expect(tripCountdown("2027-05-01", "2027-05-12", "2027-05-14")).toBe("Ended 2 days ago");
    expect(tripLength("2027-05-01", "2027-05-12")).toBe(12);
  });

  it("is not thrown off by daylight saving changes", () => {
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2027-10-02", "2027-10-04")).toBe(2);
  });
});
