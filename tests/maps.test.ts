import { afterEach, describe, expect, it, vi } from "vitest";
import { mapRoutes } from "../worker/routes/maps";

const env = { ORS_API_KEY: "test-key" } as never;
const google = { GOOGLE_MAPS_API_KEY: "g-key", ORS_API_KEY: "test-key" } as never;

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

  it("uses Google autocomplete when a Google key is set", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        suggestions: [
          { placePrediction: { placeId: "ChIJabc123xyz", text: { text: "76 Jervois St, Deakin ACT, Australia" }, structuredFormat: { mainText: { text: "76 Jervois St" } } } },
          { queryPrediction: { text: { text: "jervois" } } },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await mapRoutes.request("/places?q=76+jervois&session=abcdef12-3456&near=-35.3,149.1", {}, google);
    expect(await res.json()).toEqual([{ id: "ChIJabc123xyz", name: "76 Jervois St", label: "76 Jervois St, Deakin ACT, Australia" }]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://places.googleapis.com/v1/places:autocomplete");
    expect((init.headers as Record<string, string>)["X-Goog-Api-Key"]).toBe("g-key");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ input: "76 jervois", sessionToken: "abcdef12-3456" });
    expect(body.locationBias.circle.center).toEqual({ latitude: -35.3, longitude: 149.1 });
  });

  it("looks up Google place coordinates", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({ location: { latitude: -35.31, longitude: 149.09 }, formattedAddress: "76 Jervois St, Deakin ACT 2600", displayName: { text: "76 Jervois St" } }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const res = await mapRoutes.request("/place/ChIJabc123xyz?session=abcdef12-3456", {}, google);
    expect(await res.json()).toEqual({ label: "76 Jervois St, Deakin ACT 2600", name: "76 Jervois St", lat: -35.31, lng: 149.09 });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("https://places.googleapis.com/v1/places/ChIJabc123xyz?sessionToken=abcdef12-3456");
  });

  it("gets Google route distance and duration", async () => {
    const fetchMock = vi.fn(async () => Response.json({ routes: [{ distanceMeters: 70412, duration: "3920s" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await mapRoutes.request("/route?fromLat=-35.3&fromLng=149.1&toLat=-35.9&toLng=146.9&mode=bike", {}, google);
    expect(await res.json()).toEqual({ distanceKm: 70.4, durationMin: 65 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://routes.googleapis.com/directions/v2:computeRoutes");
    const body = JSON.parse(String(init.body));
    expect(body.travelMode).toBe("BICYCLE");
    expect(body.origin.location.latLng).toEqual({ latitude: -35.3, longitude: 149.1 });
  });

  it("says maps aren't set up without a key", async () => {
    const res = await mapRoutes.request("/places?q=rome", {}, {} as never);
    expect(res.status).toBe(503);
  });
});
