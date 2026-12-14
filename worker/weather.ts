import { townOf } from "../shared/places";
import { firstForecastDay, weatherSource, type DayWeather, type WeatherPoint } from "../shared/weather";
import type { Env } from "./env";

/*
 * Weather from Open-Meteo (https://open-meteo.com): free and keyless for
 * non-commercial use, data under CC BY 4.0 (the app credits it).
 * Forecasts cover today + 15 days and the last 92 days; older days come from
 * the historical archive. Subrequests are cached at Cloudflare's edge.
 */
const FORECAST = "https://api.open-meteo.com/v1/forecast";
const ARCHIVE = "https://archive-api.open-meteo.com/v1/archive";
const GEOCODE = "https://geocoding-api.open-meteo.com/v1/search";
const GOOGLE_SEARCH = "https://places.googleapis.com/v1/places:searchText";

/** Keeps one trip from fanning out into lots of calls. */
const MAX_LOOKUPS = 12;

const cacheGet = (url: string, ttl: number) => fetch(url, { cf: { cacheTtl: ttl, cacheEverything: true } } as RequestInit);

/** Today's date where the trip is. */
export function todayIn(timeZone: string | null | undefined, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone || "UTC", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

/** Coordinates for a trip destination like "Tasmania" or "Rome, Italy". */
export async function geocode(env: Env, text: string): Promise<WeatherPoint | null> {
  const q = text.trim().slice(0, 120);
  if (!q) return null;
  const label = townOf(q);
  if (env.GOOGLE_MAPS_API_KEY) {
    const cache = typeof caches !== "undefined" ? (caches as unknown as { default: Cache }).default : null;
    const key = `https://weather.holiyays.internal/geocode?q=${encodeURIComponent(q.toLowerCase())}`;
    const hit = await cache?.match(key);
    if (hit) return (await hit.json()) as WeatherPoint | null;
    const res = await fetch(GOOGLE_SEARCH, {
      method: "POST",
      headers: { "content-type": "application/json", "X-Goog-Api-Key": env.GOOGLE_MAPS_API_KEY, "X-Goog-FieldMask": "places.location" },
      body: JSON.stringify({ textQuery: q, pageSize: 1 }),
    });
    if (res.ok) {
      const d = (await res.json()) as { places?: { location?: { latitude: number; longitude: number } }[] };
      const loc = d.places?.[0]?.location;
      const point = loc ? { lat: loc.latitude, lng: loc.longitude, label } : null;
      await cache?.put(key, Response.json(point, { headers: { "cache-control": "max-age=2592000" } }));
      return point;
    }
    console.error("weather geocode failed", res.status);
  }
  const res = await cacheGet(`${GEOCODE}?${new URLSearchParams({ name: label || q, count: "1", language: "en", format: "json" })}`, 2592000);
  if (!res.ok) return null;
  const d = (await res.json()) as { results?: { latitude: number; longitude: number; name: string }[] };
  const r = d.results?.[0];
  return r ? { lat: r.latitude, lng: r.longitude, label: label || r.name } : null;
}

interface Daily {
  time: string[];
  weather_code?: (number | null)[];
  temperature_2m_max?: (number | null)[];
  temperature_2m_min?: (number | null)[];
  precipitation_probability_max?: (number | null)[];
  precipitation_sum?: (number | null)[];
}

const round = (n: number | null | undefined) => (n == null ? null : Math.round(n));

/** Weather for each day at its place. Days with no place, or whose lookup fails, are left out. */
export async function weatherForDays(places: Map<string, WeatherPoint | null>, today: string): Promise<Record<string, DayWeather>> {
  const out: Record<string, DayWeather> = {};
  // Group days by place (to ~1 km) and by which API covers them.
  const groups = new Map<string, { point: WeatherPoint; source: "forecast" | "archive"; days: string[] }>();
  for (const [day, point] of places) {
    if (!point) continue;
    const source = weatherSource(day, today);
    if (source === "later") {
      out[day] = { status: "later", place: point.label, from: firstForecastDay(day) };
      continue;
    }
    const key = `${source}:${point.lat.toFixed(2)},${point.lng.toFixed(2)}`;
    const g = groups.get(key) ?? { point, source, days: [] };
    g.days.push(day);
    groups.set(key, g);
  }

  await Promise.all(
    [...groups.values()].slice(0, MAX_LOOKUPS).map(async ({ point, source, days }) => {
      days.sort();
      const params = new URLSearchParams({
        latitude: point.lat.toFixed(3),
        longitude: point.lng.toFixed(3),
        daily: ["weather_code", "temperature_2m_max", "temperature_2m_min", "precipitation_sum", ...(source === "forecast" ? ["precipitation_probability_max"] : [])].join(","),
        timezone: "auto",
        start_date: days[0],
        end_date: days[days.length - 1],
      });
      try {
        const res = await cacheGet(`${source === "forecast" ? FORECAST : ARCHIVE}?${params}`, source === "forecast" ? 1800 : 604800);
        if (!res.ok) {
          console.error("weather lookup failed", res.status, (await res.text()).slice(0, 200));
          return;
        }
        const { daily } = (await res.json()) as { daily?: Daily };
        if (!daily?.time) return;
        for (const day of days) {
          const i = daily.time.indexOf(day);
          const code = daily.weather_code?.[i];
          const max = round(daily.temperature_2m_max?.[i]);
          const min = round(daily.temperature_2m_min?.[i]);
          if (i < 0 || code == null || max == null || min == null) continue;
          out[day] = {
            status: "ok",
            place: point.label,
            kind: day < today ? "recorded" : "forecast",
            code,
            max,
            min,
            rainChance: day < today ? null : round(daily.precipitation_probability_max?.[i]),
            rainMm: daily.precipitation_sum?.[i] == null ? null : Math.round(daily.precipitation_sum[i]! * 10) / 10,
          };
        }
      } catch (err) {
        console.error("weather lookup failed", err);
      }
    }),
  );
  return out;
}
