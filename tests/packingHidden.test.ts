import { describe, expect, it } from "vitest";
import { whyHidden } from "../src/pages/trip/packingGroups";

const view = { partId: null, toBuyOnly: false, hidePacked: false, pickedCategories: [], categoryKey: "" };
const item = { partIds: [] as string[], toBuy: false, packed: false };

describe("why a newly added packing item is hidden", () => {
  it("shows everything on the whole trip with no filters", () => {
    expect(whyHidden({ ...item, partIds: ["b"] }, view)).toBeNull();
  });

  it("hides an item tagged only for another part while viewing a part", () => {
    expect(whyHidden({ ...item, partIds: ["b"] }, { ...view, partId: "a" })).toBe("part");
    expect(whyHidden({ ...item, partIds: ["a", "b"] }, { ...view, partId: "a" })).toBeNull();
    expect(whyHidden(item, { ...view, partId: "a" })).toBeNull();
  });

  it("notices filters that hide it", () => {
    expect(whyHidden(item, { ...view, toBuyOnly: true })).toBe("filters");
    expect(whyHidden({ ...item, toBuy: true }, { ...view, toBuyOnly: true })).toBeNull();
    expect(whyHidden(item, { ...view, pickedCategories: ["beach"], categoryKey: "toiletries" })).toBe("filters");
    expect(whyHidden(item, { ...view, pickedCategories: ["beach"], categoryKey: "beach" })).toBeNull();
  });
});
