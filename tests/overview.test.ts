import { describe, expect, it } from "vitest";
import { carriedPlans, groupDays } from "../src/lib/overview";
import { tripDays } from "../src/lib/dates";
import type { ItineraryItem } from "../shared/types";

type Plan = Pick<ItineraryItem, "id" | "type" | "day" | "endDay" | "cancelled">;
const plan = (id: string, day: string, endDay: string | null, extra: Partial<Plan> = {}): Plan => ({ id, type: "activity", day, endDay, cancelled: false, ...extra });
const view = (plans: Plan[], start: string, end: string) => {
  const days = tripDays(start, end, plans.map((p) => p.day));
  const carried = carriedPlans(plans, days);
  const groups = groupDays(days, new Set(plans.map((p) => p.day)), carried);
  return { carried, rows: groups.map((g) => [g.kind, g.days[0], g.days.length]) };
};

describe("itinerary overview", () => {
  const raft = plan("raft", "2027-01-29", "2027-02-18");

  it("shows a long activity on every day, not as free days", () => {
    const { carried, rows } = view([raft], "2027-01-28", "2027-02-20");
    expect(carried.size).toBe(20);
    expect(rows).toEqual([
      ["day", "2027-01-28", 1],
      ["day", "2027-01-29", 1],
      ["ongoing", "2027-01-30", 19],
      ["day", "2027-02-18", 1],
      ["empty", "2027-02-19", 2],
    ]);
  });

  it("splits the run where something else is planned", () => {
    const { rows } = view([raft, plan("dinner", "2027-02-05", null)], "2027-01-29", "2027-02-18");
    expect(rows).toEqual([
      ["day", "2027-01-29", 1],
      ["ongoing", "2027-01-30", 6],
      ["day", "2027-02-05", 1],
      ["ongoing", "2027-02-06", 12],
      ["day", "2027-02-18", 1],
    ]);
  });

  it("keeps a card for each night of a stay", () => {
    const { rows } = view([plan("hotel", "2027-03-01", "2027-03-04", { type: "stay" })], "2027-03-01", "2027-03-04");
    expect(rows.map((r) => r[0])).toEqual(["day", "day", "day", "day"]);
  });

  it("ignores cancelled plans and flights that land the day before", () => {
    const { carried } = view(
      [{ ...raft, cancelled: true }, plan("flight", "2027-02-02", "2027-02-01", { type: "travel" })],
      "2027-01-29",
      "2027-02-18",
    );
    expect(carried.size).toBe(0);
  });
});
