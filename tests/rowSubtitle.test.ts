import { describe, expect, it } from "vitest";
import { rowSubtitle } from "../src/lib/rowSubtitle";

const base = { mode: null, fromPlace: null, toPlace: null, location: null };

describe("rowSubtitle", () => {
  it("hides the route when the title already names both places", () => {
    expect(rowSubtitle({ ...base, title: "Jindera to Harrietville", mode: "car", fromPlace: "58 Highfield Lane, Jindera NSW, Australia", toPlace: "Harrietville VIC, Australia" })).toBeNull();
  });
  it("shows short place names when the title is custom", () => {
    expect(rowSubtitle({ ...base, title: "Flight to Rome", mode: "plane", fromPlace: "Sydney Airport, Mascot NSW, Australia", toPlace: "Rome, Italy" })).toBe("Sydney Airport → Rome");
  });
  it("hides a location that repeats the title", () => {
    expect(rowSubtitle({ ...base, title: "Bright Porepunkah Holiday Park", location: "Bright Porepunkah Holiday Park, Great Alpine Road, Porepunkah VIC" })).toBeNull();
  });
  it("shortens other locations", () => {
    expect(rowSubtitle({ ...base, title: "Dinner", location: "Da Enzo, 12 Main St, Bright VIC" })).toBe("Da Enzo");
  });
});

describe("rowSubtitle street addresses", () => {
  it("uses the town for a street address", () => {
    expect(rowSubtitle({ title: "Day ride", mode: "bike", fromPlace: "58 Highfield Lane, Jindera NSW 2642, Australia", toPlace: "Bright VIC, Australia", location: null })).toBe("Jindera → Bright");
  });
});
