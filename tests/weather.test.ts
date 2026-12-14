import { afterEach, describe, expect, it, vi } from "vitest";
import { dayPlaces, weatherLabel, weatherSource } from "../shared/weather";
import { geocode, todayIn, weatherForDays } from "../worker/weather";

afterEach(() => vi.unstubAllGlobals());

const plan = (p: Partial<Parameters<typeof dayPlaces>[1][number]>) => ({
  type: "activity",
  day: "2026-12-01",
  endDay: null,
  startTime: null,
  location: null,
  toPlace: null,
  fromLat: null,
  fromLng: null,
  toLat: null,
  toLng: null,
  ...p,
});

describe("weather places", () => {
  const rome = { lat: 41.9, lng: 12.5, label: "Rome" };
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];

  it("uses stays for the nights, arrivals on travel days, and carries the last place forward", () => {
    const plans = [
      plan({ type: "stay", day: "2026-12-01", endDay: "2026-12-03", location: "Via Roma 1, Florence, Italy", fromLat: 43.77, fromLng: 11.25 }),
      plan({ type: "travel", day: "2026-12-03", startTime: "10:00", toPlace: "Venezia Santa Lucia, Venice", toLat: 45.44, toLng: 12.32 }),
    ];
    const out = dayPlaces(days, plans, rome);
    expect(out.get("2026-12-01")?.lat).toBe(43.77);
    expect(out.get("2026-12-02")?.lat).toBe(43.77);
    // Check-out day with a train to Venice: Venice.
    expect(out.get("2026-12-03")?.lat).toBe(45.44);
    expect(out.get("2026-12-04")?.lat).toBe(45.44);
    expect(out.get("2026-12-05")?.label).toBe("Venezia Santa Lucia");
  });

  it("falls back to the destination and ignores places without coordinates", () => {
    const out = dayPlaces(days.slice(0, 2), [plan({ type: "stay", location: "Somewhere" })], rome);
    expect(out.get("2026-12-01")).toEqual(rome);
    expect(dayPlaces(["2026-12-01"], [], null).get("2026-12-01")).toBeNull();
  });

  it("picks forecast, archive or later by distance from today", () => {
    expect(weatherSource("2026-12-14", "2026-12-14")).toBe("forecast");
    expect(weatherSource("2026-12-29", "2026-12-14")).toBe("forecast");
    expect(weatherSource("2026-12-30", "2026-12-14")).toBe("later");
    expect(weatherSource("2026-09-13", "2026-12-14")).toBe("forecast");
    expect(weatherSource("2026-09-12", "2026-12-14")).toBe("archive");
  });

  it("names WMO codes", () => {
    expect(weatherLabel(0)).toEqual({ label: "Sunny", icon: "sun" });
    expect(weatherLabel(63).icon).toBe("rain");
    expect(weatherLabel(95).icon).toBe("storm");
  });

  it("works out today in the trip's time zone", () => {
    const now = new Date("2026-12-14T20:00:00Z");
    expect(todayIn("Australia/Sydney", now)).toBe("2026-12-15");
    expect(todayIn("America/New_York", now)).toBe("2026-12-14");
    expect(todayIn(null, now)).toBe("2026-12-14");
    expect(todayIn("Not/AZone", now)).toBe("2026-12-14");
  });
});

describe("weather lookups", () => {
  const sydney = { lat: -33.87, lng: 151.21, label: "Sydney" };

  it("asks Open-Meteo once per place and source, and marks past days recorded", async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const u = new URL(url);
      const start = u.searchParams.get("start_date")!;
      if (u.hostname === "archive-api.open-meteo.com") {
        return Response.json({ daily: { time: [start], weather_code: [61], temperature_2m_max: [18.4], temperature_2m_min: [11.6], precipitation_sum: [4.25] } });
      }
      return Response.json({
        daily: {
          time: ["2026-12-13", "2026-12-14", "2026-12-15"],
          weather_code: [0, 2, 3],
          temperature_2m_max: [30.2, 27.5, null],
          temperature_2m_min: [19, 18.2, 17],
          precipitation_probability_max: [5, 40, 60],
          precipitation_sum: [0, 1.2, 3],
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const places = new Map([
      ["2026-01-10", sydney],
      ["2026-12-13", sydney],
      ["2026-12-14", sydney],
      ["2026-12-15", sydney],
      ["2027-01-20", sydney],
      ["2027-01-21", null],
    ]);
    const out = await weatherForDays(places, "2026-12-14");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const forecastUrl = fetchMock.mock.calls.map((c) => String(c[0])).find((u) => u.includes("api.open-meteo.com/v1/forecast"))!;
    expect(forecastUrl).toContain("start_date=2026-12-13&end_date=2026-12-15");
    expect(forecastUrl).toContain("precipitation_probability_max");
    expect(out["2026-01-10"]).toEqual({ status: "ok", place: "Sydney", kind: "recorded", code: 61, max: 18, min: 12, rainChance: null, rainMm: 4.3 });
    expect(out["2026-12-13"]).toMatchObject({ kind: "recorded", rainChance: null });
    expect(out["2026-12-14"]).toEqual({ status: "ok", place: "Sydney", kind: "forecast", code: 2, max: 28, min: 18, rainChance: 40, rainMm: 1.2 });
    // Missing data is left out rather than guessed.
    expect(out["2026-12-15"]).toBeUndefined();
    expect(out["2027-01-20"]).toEqual({ status: "later", place: "Sydney", from: "2027-01-05" });
    expect(out["2027-01-21"]).toBeUndefined();
  });

  it("stays quiet when Open-Meteo fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("busy", { status: 429 })));
    expect(await weatherForDays(new Map([["2026-12-14", sydney]]), "2026-12-14")).toEqual({});
  });

  it("geocodes a destination with Open-Meteo when there's no Google key", async () => {
    const fetchMock = vi.fn(async () => Response.json({ results: [{ latitude: 41.89, longitude: 12.48, name: "Rome" }] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await geocode({} as never, "Rome, Italy")).toEqual({ lat: 41.89, lng: 12.48, label: "Rome" });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("geocoding-api.open-meteo.com/v1/search?name=Rome");
  });
});
