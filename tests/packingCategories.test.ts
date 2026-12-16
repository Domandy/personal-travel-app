import { describe, expect, it } from "vitest";
import { categoryKey, comparePackingItems } from "../shared/types";
import { parseCategoryName, parseIdList, parsePackingItem } from "../worker/validate";

describe("packing categories", () => {
  it("tidies category names and rejects empty or long ones", () => {
    expect(parseCategoryName("  Beach   stuff ")).toBe("Beach stuff");
    expect(() => parseCategoryName("   ")).toThrow();
    expect(() => parseCategoryName("x".repeat(41))).toThrow();
    expect(() => parseCategoryName(3)).toThrow();
  });

  it("treats names that differ only by case or spacing as one category", () => {
    expect(categoryKey(" Beach  Stuff")).toBe(categoryKey("beach stuff"));
    expect(categoryKey("Beach")).not.toBe(categoryKey("Beaches"));
  });

  it("takes either an existing category, none, or a new name", () => {
    expect(parsePackingItem({ name: "Towel", categoryId: "abc" }, false)).toEqual({ name: "Towel", categoryId: "abc" });
    expect(parsePackingItem({ categoryId: null }, true)).toEqual({ categoryId: null });
    expect(parsePackingItem({ categoryId: "" }, true)).toEqual({ categoryId: null });
    expect(parsePackingItem({ newCategory: " Beach " }, true)).toEqual({ newCategory: "Beach" });
    // A new name wins over an id.
    expect(parsePackingItem({ newCategory: "Car", categoryId: "abc" }, true)).toEqual({ newCategory: "Car" });
    expect(parsePackingItem({ name: "Hat" }, false)).toEqual({ name: "Hat" });
    expect(() => parsePackingItem({ categoryId: 4 }, true)).toThrow();
  });

  it("checks new orders", () => {
    expect(parseIdList(["a", "b"], "Items")).toEqual(["a", "b"]);
    expect(() => parseIdList(["a", "a"], "Items")).toThrow();
    expect(() => parseIdList("a", "Items")).toThrow();
    expect(() => parseIdList([1], "Items")).toThrow();
  });

  it("orders items by position, then when they were added", () => {
    const items = [
      { id: "c", position: 1, createdAt: "2026-01-01" },
      { id: "b", position: 0, createdAt: "2026-01-02" },
      { id: "a", position: 0, createdAt: "2026-01-01" },
    ];
    expect(items.sort(comparePackingItems).map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});
