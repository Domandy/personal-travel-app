import { describe, expect, it } from "vitest";
import { pickScene } from "../shared/scenes";
import { isTripColor, tripColorKey } from "../shared/palette";

describe("pickScene", () => {
  it("uses the owner's choice when set", () => {
    expect(pickScene({ scene: "forest", destination: "Tokyo" })).toBe("forest");
  });
  it("guesses from the destination", () => {
    expect(pickScene({ destination: "Uluru, NT" })).toBe("desert");
    expect(pickScene({ destination: "Airlie Beach, Whitsundays" })).toBe("tropics");
    expect(pickScene({ destination: "Lorne", name: "Great Ocean Road" })).toBe("coast");
    expect(pickScene({ destination: "Queenstown, New Zealand" })).toBe("lakes");
    expect(pickScene({ destination: "Cortina, Dolomites" })).toBe("mountains");
    expect(pickScene({ destination: "Katoomba", name: "Blue Mountains weekend" })).toBe("forest");
    expect(pickScene({ destination: "Niseko, Hokkaido" })).toBe("snow");
    expect(pickScene({ destination: "Siena, Tuscany" })).toBe("countryside");
    expect(pickScene({ destination: "Tokyo & Kyoto" })).toBe("city");
  });
  it("falls back to the time zone, then countryside", () => {
    expect(pickScene({ destination: "Nadi", timeZone: "Pacific/Fiji" })).toBe("tropics");
    expect(pickScene({ destination: "Somewhere new" })).toBe("countryside");
    expect(pickScene({ scene: "nope", destination: null })).toBe("countryside");
  });
});

describe("trip colours", () => {
  it("maps retro colours onto the new palette", () => {
    expect(isTripColor("sunset")).toBe(true);
    expect(tripColorKey("sunset")).toBe("apricot");
    expect(tripColorKey("olive")).toBe("leaf");
    expect(tripColorKey("leaf")).toBe("leaf");
    expect(tripColorKey(undefined)).toBe("apricot");
    expect(isTripColor("neon")).toBe(false);
  });
});
