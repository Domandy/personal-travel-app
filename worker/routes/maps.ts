import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../env";
import { townFromComponents } from "../../shared/places";
import type { ChargerResult, PlaceResult, PlaceSuggestion, RouteResult } from "../../shared/types";

/*
 * Thin proxy so map API keys stay on the server.
 * Google Maps (Places API (New) + Routes API) when GOOGLE_MAPS_API_KEY is set,
 * otherwise OpenRouteService (free, weaker on Australian street addresses).
 */
const GOOGLE_PLACES = "https://places.googleapis.com/v1";
const GOOGLE_TILES = "https://tile.googleapis.com";
const GOOGLE_ROUTES = "https://routes.googleapis.com/directions/v2:computeRoutes";
// api.openrouteservice.org was shut down in Nov 2026; HeiGIT hosts the same APIs here.
const ORS_GEOCODE = "https://api.heigit.org/pelias/v1";
const ORS_DIRECTIONS = "https://api.heigit.org/openrouteservice/v2/directions";

const ORS_PROFILES: Record<string, string> = {
  car: "driving-car",
  bus: "driving-car",
  bike: "cycling-regular",
  ebike: "cycling-electric",
  walk: "foot-hiking",
};
const GOOGLE_MODES: Record<string, string> = { car: "DRIVE", bus: "DRIVE", bike: "BICYCLE", ebike: "BICYCLE", walk: "WALK" };

type Bindings = AppEnv["Bindings"];
type Provider = { kind: "google"; key: string } | { kind: "ors"; key: string };

function provider(env: Bindings): Provider {
  if (env.GOOGLE_MAPS_API_KEY) return { kind: "google", key: env.GOOGLE_MAPS_API_KEY };
  if (env.ORS_API_KEY) return { kind: "ors", key: env.ORS_API_KEY };
  throw new HTTPException(503, { message: "Maps aren't set up yet" });
}

async function fail(what: string, res: Response, message: string): Promise<never> {
  console.error(`${what} failed`, res.status, (await res.text()).slice(0, 300));
  throw new HTTPException(502, { message });
}

// Map Tiles API session tokens last about two weeks; keep one per isolate.
let tileSession: { token: string; expires: number } | null = null;
async function tilesToken(key: string): Promise<string> {
  if (tileSession && tileSession.expires > Date.now() + 3600_000) return tileSession.token;
  const res = await fetch(`${GOOGLE_TILES}/v1/createSession?key=${key}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mapType: "roadmap", language: "en-AU", region: "AU", scale: "scaleFactor2x", highDpi: true }),
  });
  if (!res.ok) await fail("map tiles session", res, "The map isn't responding");
  const d = (await res.json()) as { session: string; expiry?: string };
  tileSession = { token: d.session, expires: d.expiry ? Number(d.expiry) * 1000 : Date.now() + 86400_000 };
  return d.session;
}

const session = (s: string | undefined) => (s && /^[\w-]{8,64}$/.test(s) ? s : undefined);

export const mapRoutes = new Hono<AppEnv>()
  .get("/status", (c) =>
    c.json({
      enabled: !!(c.env.GOOGLE_MAPS_API_KEY || c.env.ORS_API_KEY),
      chargers: !!c.env.GOOGLE_MAPS_API_KEY,
      tiles: c.env.GOOGLE_MAPS_API_KEY ? "google" : "osm",
    }),
  )

  .get("/places", async (c) => {
    const text = (c.req.query("q") ?? "").trim().slice(0, 120);
    if (text.length < 3) return c.json([]);
    const p = provider(c.env);
    const near = c.req.query("near")?.split(",").map(Number);
    const hasNear = near?.length === 2 && near.every(Number.isFinite);

    if (p.kind === "google") {
      const body: Record<string, unknown> = { input: text };
      const token = session(c.req.query("session"));
      if (token) body.sessionToken = token;
      if (hasNear) body.locationBias = { circle: { center: { latitude: near![0], longitude: near![1] }, radius: 50000 } };
      const res = await fetch(`${GOOGLE_PLACES}/places:autocomplete`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Goog-Api-Key": p.key,
          "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text,suggestions.placePrediction.structuredFormat",
        },
        body: JSON.stringify(body),
      });
      if (!res.ok) await fail("place search", res, "Place search isn't responding");
      const data = (await res.json()) as {
        suggestions?: { placePrediction?: { placeId: string; text?: { text: string }; structuredFormat?: { mainText?: { text: string } } } }[];
      };
      const out: PlaceSuggestion[] = (data.suggestions ?? [])
        .flatMap((s) => (s.placePrediction ? [s.placePrediction] : []))
        .map((pp) => {
          const label = pp.text?.text ?? "";
          return { id: pp.placeId, label, name: pp.structuredFormat?.mainText?.text ?? label };
        });
      return c.json(out);
    }

    const params = new URLSearchParams({ api_key: p.key, text, size: "6" });
    if (hasNear) {
      params.set("focus.point.lat", String(near![0]));
      params.set("focus.point.lon", String(near![1]));
    }
    const res = await fetch(`${ORS_GEOCODE}/autocomplete?${params}`, {
      headers: { Authorization: p.key, accept: "application/json" },
      cf: { cacheTtl: 86400, cacheEverything: true },
    } as RequestInit);
    if (!res.ok) await fail("place search", res, "Place search isn't responding");
    const data = (await res.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: { label?: string; name?: string; locality?: string; localadmin?: string } }[];
    };
    const places: PlaceSuggestion[] = (data.features ?? []).map((f) => ({
      label: f.properties.label ?? f.properties.name ?? "",
      name: f.properties.name ?? f.properties.label ?? "",
      lng: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
      town: f.properties.locality ?? f.properties.localadmin ?? null,
    }));
    return c.json(places);
  })

  // Google roadmap tiles, proxied so the key stays on the server.
  .get("/tiles/:z/:x/:y", async (c) => {
    const p = provider(c.env);
    if (p.kind !== "google") throw new HTTPException(404, { message: "Not found" });
    const [z, x, y] = ["z", "x", "y"].map((k) => Number(c.req.param(k)));
    if (![z, x, y].every(Number.isInteger) || z < 0 || z > 22 || x < 0 || y < 0 || x >= 2 ** z || y >= 2 ** z) {
      throw new HTTPException(400, { message: "Bad tile" });
    }
    const get = async () => fetch(`${GOOGLE_TILES}/v1/2dtiles/${z}/${x}/${y}?session=${await tilesToken(p.key)}&key=${p.key}`);
    let res = await get();
    if (res.status === 401 || res.status === 403) {
      tileSession = null;
      res = await get();
    }
    if (!res.ok) await fail("map tile", res, "The map isn't responding");
    return new Response(res.body, {
      headers: { "content-type": res.headers.get("content-type") ?? "image/png", "cache-control": "private, max-age=86400" },
    });
  })

  // Copyright text Google requires next to its tiles, for the visible area.
  .get("/tiles-attribution", async (c) => {
    const p = provider(c.env);
    if (p.kind !== "google") return c.json({ copyright: "" });
    const q = c.req.query();
    const nums = [q.zoom, q.north, q.south, q.east, q.west].map(Number);
    if (!nums.every(Number.isFinite)) throw new HTTPException(400, { message: "Bad viewport" });
    const [zoom, north, south, east, west] = nums;
    const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
    const params = new URLSearchParams({
      session: await tilesToken(p.key),
      key: p.key,
      zoom: String(Math.round(zoom)),
      north: String(clamp(north, 89.9)),
      south: String(clamp(south, 89.9)),
      east: String(clamp(east, 179.9)),
      west: String(clamp(west, 179.9)),
    });
    const res = await fetch(`${GOOGLE_TILES}/tile/v1/viewport?${params}`);
    if (!res.ok) return c.json({ copyright: "Map data ©Google" });
    const d = (await res.json()) as { copyright?: string };
    return c.json({ copyright: d.copyright ?? "" });
  })

  // Coordinates for a Google suggestion. Ends the billing session started by /places.
  .get("/place/:id", async (c) => {
    const p = provider(c.env);
    if (p.kind !== "google") throw new HTTPException(404, { message: "Not found" });
    const id = c.req.param("id");
    if (!/^[\w-]{10,300}$/.test(id)) throw new HTTPException(400, { message: "Unknown place" });
    const token = session(c.req.query("session"));
    const res = await fetch(`${GOOGLE_PLACES}/places/${id}${token ? `?sessionToken=${token}` : ""}`, {
      headers: { "X-Goog-Api-Key": p.key, "X-Goog-FieldMask": "location,formattedAddress,displayName,addressComponents" },
    });
    if (res.status === 404 || res.status === 400) throw new HTTPException(404, { message: "Couldn't find that place" });
    if (!res.ok) await fail("place lookup", res, "Place search isn't responding");
    const d = (await res.json()) as {
      location?: { latitude: number; longitude: number };
      formattedAddress?: string;
      displayName?: { text?: string };
      addressComponents?: { longText?: string; types?: string[] }[];
    };
    if (!d.location) throw new HTTPException(404, { message: "Couldn't find that place" });
    const out: PlaceResult = {
      label: d.formattedAddress ?? d.displayName?.text ?? "",
      name: d.displayName?.text ?? d.formattedAddress ?? "",
      lat: d.location.latitude,
      lng: d.location.longitude,
      town: townFromComponents(d.addressComponents),
    };
    return c.json(out);
  })

  .get("/route", async (c) => {
    const q = c.req.query();
    const nums = [q.fromLat, q.fromLng, q.toLat, q.toLng].map(Number);
    if (!nums.every(Number.isFinite)) throw new HTTPException(400, { message: "Pick both places from the search first" });
    const [fromLat, fromLng, toLat, toLng] = nums;
    const mode = q.mode ?? "car";
    const withLine = q.polyline === "1";
    const p = provider(c.env);
    const noRoute = () => new HTTPException(422, { message: "Couldn't find a route between those places" });

    if (p.kind === "google") {
      const res = await fetch(GOOGLE_ROUTES, {
        method: "POST",
        headers: { "content-type": "application/json", "X-Goog-Api-Key": p.key, "X-Goog-FieldMask": `routes.distanceMeters,routes.duration${withLine ? ",routes.polyline.encodedPolyline" : ""}` },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: fromLat, longitude: fromLng } } },
          destination: { location: { latLng: { latitude: toLat, longitude: toLng } } },
          travelMode: GOOGLE_MODES[mode] ?? "DRIVE",
          units: "METRIC",
        }),
      });
      if (res.status === 400 || res.status === 404) throw noRoute();
      if (!res.ok) await fail("routing", res, "Routing isn't responding");
      const data = (await res.json()) as { routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[] };
      const r = data.routes?.[0];
      if (!r?.distanceMeters) throw noRoute();
      const seconds = parseFloat(r.duration ?? "0") || 0;
      const out: RouteResult = { distanceKm: Math.round(r.distanceMeters / 100) / 10, durationMin: Math.round(seconds / 60) };
      if (withLine && r.polyline?.encodedPolyline) out.polyline = r.polyline.encodedPolyline;
      return c.json(out);
    }

    const profile = ORS_PROFILES[mode] ?? "driving-car";
    const res = await fetch(`${ORS_DIRECTIONS}/${profile}`, {
      method: "POST",
      headers: { Authorization: p.key, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ coordinates: [[fromLng, fromLat], [toLng, toLat]], instructions: false }),
    });
    if (res.status === 404 || res.status === 400) throw noRoute();
    if (!res.ok) await fail("routing", res, "Routing isn't responding");
    const data = (await res.json()) as { routes?: { summary?: { distance?: number; duration?: number }; geometry?: string }[] };
    const s = data.routes?.[0]?.summary;
    if (!s?.distance) throw noRoute();
    const out: RouteResult = { distanceKm: Math.round(s.distance / 100) / 10, durationMin: Math.round((s.duration ?? 0) / 60) };
    // ORS returns the same encoded polyline format (precision 5) by default.
    if (withLine && typeof data.routes?.[0]?.geometry === "string") out.polyline = data.routes[0].geometry;
    return c.json(out);
  })

  // EV chargers along a route (Google only). Uses an Enterprise-tier field, so only call on demand.
  .post("/chargers", async (c) => {
    const p = provider(c.env);
    if (p.kind !== "google") throw new HTTPException(501, { message: "Charger search needs the Google Maps key" });
    const body = (await c.req.json().catch(() => null)) as { polyline?: unknown } | null;
    const polyline = typeof body?.polyline === "string" ? body.polyline : "";
    if (!polyline || polyline.length > 100_000) throw new HTTPException(400, { message: "Work out the route first" });
    const res = await fetch(`${GOOGLE_PLACES}/places:searchText`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "X-Goog-Api-Key": p.key,
        "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.evChargeOptions",
      },
      body: JSON.stringify({
        textQuery: "EV charging station",
        includedType: "electric_vehicle_charging_station",
        pageSize: 20,
        searchAlongRouteParameters: { polyline: { encodedPolyline: polyline } },
      }),
    });
    if (!res.ok) await fail("charger search", res, "Charger search isn't responding");
    type Agg = { type?: string; maxChargeRateKw?: number; count?: number };
    const data = (await res.json()) as {
      places?: {
        id: string;
        displayName?: { text?: string };
        formattedAddress?: string;
        location?: { latitude: number; longitude: number };
        evChargeOptions?: { connectorAggregation?: Agg[] };
      }[];
    };
    const out: ChargerResult[] = (data.places ?? [])
      .filter((pl) => pl.location)
      .map((pl) => {
        const connectors = (pl.evChargeOptions?.connectorAggregation ?? []).map((a) => ({
          type: connectorLabel(a.type),
          count: a.count ?? 0,
          maxKw: a.maxChargeRateKw ?? null,
        }));
        const kws = connectors.map((x) => x.maxKw ?? 0);
        return {
          id: pl.id,
          name: pl.displayName?.text ?? "Charger",
          address: pl.formattedAddress ?? "",
          lat: pl.location!.latitude,
          lng: pl.location!.longitude,
          maxKw: kws.length ? Math.max(...kws) || null : null,
          connectors,
        };
      });
    return c.json(out);
  });

function connectorLabel(t: string | undefined) {
  const labels: Record<string, string> = {
    EV_CONNECTOR_TYPE_CCS_COMBO_2: "CCS2",
    EV_CONNECTOR_TYPE_CCS_COMBO_1: "CCS1",
    EV_CONNECTOR_TYPE_CHADEMO: "CHAdeMO",
    EV_CONNECTOR_TYPE_TYPE_2: "Type 2",
    EV_CONNECTOR_TYPE_J1772: "Type 1",
    EV_CONNECTOR_TYPE_TESLA: "Tesla",
    EV_CONNECTOR_TYPE_NACS: "NACS",
    EV_CONNECTOR_TYPE_UNSPECIFIED_GB_T: "GB/T",
    EV_CONNECTOR_TYPE_UNSPECIFIED_WALL_OUTLET: "Wall outlet",
  };
  return (t && labels[t]) ?? "Other";
}
