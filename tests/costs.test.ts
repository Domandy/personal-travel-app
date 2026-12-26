import { describe, expect, it } from "vitest";
import { isExtraCost } from "../shared/types";
import { parseCost, parseItineraryItem } from "../worker/validate";

const plan = (cancelled: boolean) => ({ item: { id: "i", title: "Camp", day: "2026-12-28", cancelled } });

describe("costs", () => {
  it("validates a new extra cost", () => {
    expect(parseCost({ category: "booking", label: " Cancellation fee ", amount: "140", currency: "AUD", paid: true, incurredOn: "2026-12-28" }, false)).toEqual({
      category: "booking",
      label: "Cancellation fee",
      amountMinor: 14000,
      currency: "AUD",
      paid: true,
      incurredOn: "2026-12-28",
    });
  });

  it("needs an amount and a currency", () => {
    expect(() => parseCost({ currency: "AUD" }, false)).toThrow();
    expect(() => parseCost({ amount: "", currency: "AUD" }, false)).toThrow();
    expect(() => parseCost({ amount: "5", currency: "nope" }, false)).toThrow();
    expect(() => parseCost({ amount: "-5", currency: "AUD" }, false)).toThrow();
  });

  it("only touches given fields on update and clears the date with null", () => {
    expect(parseCost({ paid: true }, true)).toEqual({ paid: true });
    expect(parseCost({ incurredOn: null }, true)).toEqual({ incurredOn: null });
    expect(parseCost({ amount: "12.5", currency: "EUR" }, true)).toEqual({ amountMinor: 1250, currency: "EUR" });
  });

  it("counts costs with no plan, or a cancelled plan, as extra", () => {
    expect(isExtraCost({ item: null })).toBe(true);
    expect(isExtraCost(plan(true))).toBe(true);
    expect(isExtraCost(plan(false))).toBe(false);
  });

  it("lets a plan be marked cancelled", () => {
    expect(parseItineraryItem({ cancelled: true }, true)).toEqual({ cancelled: true });
    expect(parseItineraryItem({ cancelled: false }, true)).toEqual({ cancelled: false });
  });
});
