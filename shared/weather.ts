import { townOf } from "./places";

/** Weather for one day of a trip, from Open-Meteo. Temperatures in °C. */
export type DayWeather =
  | {
      status: "ok";
      /** Where the weather is for, e.g. "Rome". */
      place: string;
      /** "forecast" for today and ahead, "recorded" for days that have happened. */
      kind: "forecast" | "recorded";
      /** WMO weather code (see weatherLabel). */
      code: number;
      max: number;
      min: number;
      /** Highest chance of rain that day, %, forecasts only. */
      rainChance: number | null;
      /** Rain and snow that fell or is expected, mm. */
      rainMm: number | null;
    }
  /** Too far ahead for a forecast yet. `from` is the first day it'll show. */
  | { status: "later"; place: string; from: string };

export interface TripWeather {
  /** Days with a known place. Days missing here have no place to look up. */
  days: Record<string, DayWeather>;
}

export interface WeatherPoint {
  lat: number;
  lng: number;
  label: string;
}

/** Open-Meteo forecasts reach 16 days ahead (today + 15) and keep 92 past days. */
export const FORECAST_AHEAD = 15;
export const FORECAST_BEHIND = 92;

function addDays(d: string, n: number): string {
  const date = new Date(`${d}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** Which Open-Meteo API covers a day: forecast, archive (older history), or none yet. */
export function weatherSource(day: string, today: string): "forecast" | "archive" | "later" {
  if (day > addDays(today, FORECAST_AHEAD)) return "later";
  if (day < addDays(today, -FORECAST_BEHIND)) return "archive";
  return "forecast";
}

export const firstForecastDay = (day: string) => addDays(day, -FORECAST_AHEAD);

interface PlanLike {
  type: string;
  day: string;
  endDay: string | null;
  startTime: string | null;
  location: string | null;
  toPlace: string | null;
  fromLat: number | null;
  fromLng: number | null;
  toLat: number | null;
  toLng: number | null;
}

const has = (lat: number | null, lng: number | null): boolean => lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng);

/**
 * Where to look up the weather for each day. In order:
 * a stay that covers the night (check-in through the night before check-out),
 * where the day's last trip arrives, a stay checking out that day,
 * then wherever the day before was, then the trip destination.
 */
export function dayPlaces(days: string[], plans: PlanLike[], fallback: WeatherPoint | null): Map<string, WeatherPoint | null> {
  const stays = plans.filter((p) => p.type === "stay" && has(p.fromLat, p.fromLng));
  const trips = plans
    .filter((p) => p.type === "travel" && has(p.toLat, p.toLng))
    .sort((a, b) => (a.endDay ?? a.day).localeCompare(b.endDay ?? b.day) || (a.startTime ?? "").localeCompare(b.startTime ?? ""));
  const stayPoint = (s: PlanLike): WeatherPoint => ({ lat: s.fromLat!, lng: s.fromLng!, label: townOf(s.location ?? "") });
  const out = new Map<string, WeatherPoint | null>();
  let last: WeatherPoint | null = null;
  for (const day of [...days].sort()) {
    const sleeping = stays.find((s) => s.day <= day && (s.endDay ? day < s.endDay : day === s.day));
    const arrival = trips.filter((t) => (t.endDay ?? t.day) === day).at(-1);
    const leaving = stays.find((s) => s.endDay === day);
    const point: WeatherPoint | null = sleeping
      ? stayPoint(sleeping)
      : arrival
        ? { lat: arrival.toLat!, lng: arrival.toLng!, label: townOf(arrival.toPlace ?? "") }
        : leaving
          ? stayPoint(leaving)
          : (last ?? fallback);
    out.set(day, point);
    if (point) last = point;
  }
  return out;
}

export type WeatherIcon = "sun" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "snow" | "storm";

/** Plain words and an icon for a WMO weather code. */
export function weatherLabel(code: number): { label: string; icon: WeatherIcon } {
  if (code === 0) return { label: "Sunny", icon: "sun" };
  if (code === 1) return { label: "Mostly sunny", icon: "partly" };
  if (code === 2) return { label: "Partly cloudy", icon: "partly" };
  if (code === 3) return { label: "Cloudy", icon: "cloud" };
  if (code === 45 || code === 48) return { label: "Fog", icon: "fog" };
  if (code >= 51 && code <= 57) return { label: "Drizzle", icon: "drizzle" };
  if (code >= 61 && code <= 67) return { label: code >= 65 ? "Heavy rain" : "Rain", icon: "rain" };
  if (code >= 71 && code <= 77) return { label: "Snow", icon: "snow" };
  if (code >= 80 && code <= 82) return { label: "Showers", icon: "rain" };
  if (code === 85 || code === 86) return { label: "Snow showers", icon: "snow" };
  if (code >= 95) return { label: "Storms", icon: "storm" };
  return { label: "Mixed", icon: "cloud" };
}
