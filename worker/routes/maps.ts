import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../env";
import type { PlaceResult, RouteResult } from "../../shared/types";

/*
 * Thin proxy to OpenRouteService so the API key stays on the server.
 * Docs: https://openrouteservice.org/dev/#/api-docs
 */
// api.openrouteservice.org was shut down in Nov 2026; HeiGIT hosts the same APIs here.
const GEOCODE = "https://api.heigit.org/pelias/v1";
const DIRECTIONS = "https://api.heigit.org/openrouteservice/v2/directions";

const PROFILES: Record<string, string> = {
  car: "driving-car",
  bus: "driving-car",
  bike: "cycling-regular",
  ebike: "cycling-electric",
  walk: "foot-hiking",
};

function key(env: AppEnv["Bindings"]) {
  if (!env.ORS_API_KEY) throw new HTTPException(503, { message: "Maps aren't set up yet" });
  return env.ORS_API_KEY;
}

export const mapRoutes = new Hono<AppEnv>()
  .get("/status", (c) => c.json({ enabled: !!c.env.ORS_API_KEY }))

  .get("/places", async (c) => {
    const text = (c.req.query("q") ?? "").trim();
    if (text.length < 3) return c.json([]);
    const params = new URLSearchParams({ api_key: key(c.env), text: text.slice(0, 120), size: "6" });
    const near = c.req.query("near")?.split(",").map(Number);
    if (near?.length === 2 && near.every(Number.isFinite)) {
      params.set("focus.point.lat", String(near[0]));
      params.set("focus.point.lon", String(near[1]));
    }
    const res = await fetch(`${GEOCODE}/autocomplete?${params}`, {
      headers: { Authorization: key(c.env), accept: "application/json" },
      cf: { cacheTtl: 86400, cacheEverything: true },
    } as RequestInit);
    if (!res.ok) {
      console.error("place search failed", res.status, (await res.text()).slice(0, 300));
      throw new HTTPException(502, { message: "Place search isn't responding" });
    }
    const data = (await res.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: { label?: string; name?: string } }[];
    };
    const places: PlaceResult[] = (data.features ?? []).map((f) => ({
      label: f.properties.label ?? f.properties.name ?? "",
      name: f.properties.name ?? f.properties.label ?? "",
      lng: f.geometry.coordinates[0],
      lat: f.geometry.coordinates[1],
    }));
    return c.json(places);
  })

  .get("/route", async (c) => {
    const q = c.req.query();
    const nums = [q.fromLat, q.fromLng, q.toLat, q.toLng].map(Number);
    if (!nums.every(Number.isFinite)) throw new HTTPException(400, { message: "Pick both places from the search first" });
    const [fromLat, fromLng, toLat, toLng] = nums;
    const profile = PROFILES[q.mode ?? "car"] ?? "driving-car";
    const res = await fetch(`${DIRECTIONS}/${profile}`, {
      method: "POST",
      headers: { Authorization: key(c.env), "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ coordinates: [[fromLng, fromLat], [toLng, toLat]], instructions: false }),
    });
    if (res.status === 404 || res.status === 400) throw new HTTPException(422, { message: "Couldn't find a route between those places" });
    if (!res.ok) {
      console.error("routing failed", res.status, (await res.text()).slice(0, 300));
      throw new HTTPException(502, { message: "Routing isn't responding" });
    }
    const data = (await res.json()) as { routes?: { summary?: { distance?: number; duration?: number } }[] };
    const s = data.routes?.[0]?.summary;
    if (!s?.distance) throw new HTTPException(422, { message: "Couldn't find a route between those places" });
    const out: RouteResult = { distanceKm: Math.round(s.distance / 100) / 10, durationMin: Math.round((s.duration ?? 0) / 60) };
    return c.json(out);
  });
