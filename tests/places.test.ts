import { describe, expect, it } from "vitest";
import { townFromComponents, townOf } from "../shared/places";

describe("townOf", () => {
  it("prefers the provider's town", () => expect(townOf("76 Jervois St, Deakin ACT 2600, Australia", "Canberra")).toBe("Canberra"));
  it("maps ACT addresses to Canberra", () => expect(townOf("76 Jervois St, Deakin ACT 2600, Australia")).toBe("Canberra"));
  it("reads the town after a street", () => expect(townOf("58 Highfield Ln, Jindera NSW 2642, Australia")).toBe("Jindera"));
  it("keeps a plain place name", () => expect(townOf("Cefalù, Sicily, Italy")).toBe("Cefalù"));
});

describe("townFromComponents", () => {
  it("uses locality", () =>
    expect(townFromComponents([{ longText: "Jindera", types: ["locality", "political"] }, { longText: "New South Wales", types: ["administrative_area_level_1"] }, { longText: "Australia", types: ["country"] }])).toBe("Jindera"));
  it("treats Canberra suburbs as Canberra", () =>
    expect(townFromComponents([{ longText: "Deakin", types: ["locality"] }, { longText: "Australian Capital Territory", types: ["administrative_area_level_1"] }, { longText: "Australia", types: ["country"] }])).toBe("Canberra"));
});
