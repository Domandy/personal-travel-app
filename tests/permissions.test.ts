import { describe, expect, it } from "vitest";
import { permissionsFor, redactPlan } from "../shared/permissions";

const off = { followersSeeMemories: false };

describe("permissions", () => {
  it("gives followers the itinerary overview only by default", () => {
    expect(permissionsFor("follower", off)).toEqual(["itinerary:view"]);
  });

  it("lets owners share memories with followers", () => {
    expect(permissionsFor("follower", { followersSeeMemories: true })).toEqual(["itinerary:view", "memories:view"]);
  });

  it("gives participants everything but managing the trip and its people", () => {
    const p = permissionsFor("participant", off);
    expect(p).toContain("costs:view");
    expect(p).toContain("packing:edit");
    expect(p).not.toContain("trip:manage");
    expect(p).not.toContain("people:manage");
    expect(permissionsFor("owner", off)).toEqual(expect.arrayContaining(["trip:manage", "people:manage"]));
  });

  it("strips details and costs from plans for followers", () => {
    const plan = {
      title: "Flight to Rome",
      day: "2027-01-02",
      details: { flightNumber: "QF1" },
      url: "https://example.com",
      confirmation: "ABC123",
      notes: "Seat 34A",
      vehicle: null,
      createdBy: "dom@example.com",
      expenses: [{ amountMinor: 50000, paid: true }],
      documents: [{ id: "d1", name: "E-ticket" }],
    };
    const seen = redactPlan(plan, permissionsFor("follower", off));
    expect(seen).toMatchObject({ title: "Flight to Rome", day: "2027-01-02", details: null, url: null, confirmation: null, notes: null, createdBy: "", expenses: [], documents: [] });
    expect(redactPlan(plan, permissionsFor("participant", off))).toBe(plan);
  });
});
