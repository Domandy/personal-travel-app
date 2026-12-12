import { describe, expect, it } from "vitest";
import { decodePolyline } from "../shared/polyline";

describe("decodePolyline", () => {
  it("decodes Google's reference example", () => {
    expect(decodePolyline("_p~iF~ps|U_ulLnnqC_mqNvxq`@")).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ]);
  });
  it("handles an empty string", () => expect(decodePolyline("")).toEqual([]));
});
