import { afterEach, describe, expect, it, vi } from "vitest";
import { mapRoutes } from "../worker/routes/maps";

const env = { ORS_API_KEY: "test-key" } as never;

afterEach(() => vi.unstubAllGlobals());

describe("maps proxy", () => {
  it("turns OpenRouteService autocomplete into place results", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        features: [{ geometry: { coordinates: [14.03, 38.04] }, properties: { name: "Cefalù", label: "Cefalù, Sicily, Italy" } }],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await mapRoutes.request("/places?q=cefalu", {}, env);
    expect(await res.json()).toEqual([{ name: "Cefalù", label: "Cefalù, Sicily, Italy", lat: 38.04, lng: 14.03 }]);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toContain("https://api.heigit.org/pelias/v1/autocomplete?api_key=test-key&text=cefalu");
  });

  it("returns distance in km and duration in minutes, sending lng,lat pairs", async () => {
    const fetchMock = vi.fn(async () => Response.json({ routes: [{ summary: { distance: 70412, duration: 3920 } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await mapRoutes.request("/route?fromLat=38.1&fromLng=13.3&toLat=38.0&toLng=14.0&mode=car", {}, env);
    expect(await res.json()).toEqual({ distanceKm: 70.4, durationMin: 65 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("https://api.heigit.org/openrouteservice/v2/directions/driving-car");
    expect(JSON.parse(String(init.body)).coordinates).toEqual([[13.3, 38.1], [14.0, 38.0]]);
  });

  it("says maps aren't set up without a key", async () => {
    const res = await mapRoutes.request("/places?q=rome", {}, {} as never);
    expect(res.status).toBe(503);
  });
});
