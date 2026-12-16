import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { itineraryItems, trips } from "../../db/schema";
import { getDb } from "../db";
import { tagsFor, tripAccess } from "../parts";
import { planInParts } from "../../shared/parts";
import { dayPlaces, type TripWeather } from "../../shared/weather";
import { geocode, todayIn, weatherForDays } from "../weather";
import type { AppEnv } from "../env";

/** Longest stretch of days we look weather up for. */
const MAX_DAYS = 120;

function addDays(d: string, n: number): string {
  const date = new Date(`${d}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

export const weatherRoutes = new Hono<AppEnv>().get("/:tripId/weather", async (c) => {
  const db = getDb(c.env);
  const tripId = c.req.param("tripId");
  // Weather only reveals where the trip is, which followers already see in the overview.
  const access = await tripAccess(db, tripId, c.get("email"), "follower", "itinerary:view");
  const [trip, all, tags] = await Promise.all([
    db.select({ destination: trips.destination, startDate: trips.startDate, endDate: trips.endDate, timeZone: trips.timeZone }).from(trips).where(eq(trips.id, tripId)).get(),
    db.select().from(itineraryItems).where(eq(itineraryItems.tripId, tripId)).all(),
    tagsFor(db, tripId, "itinerary"),
  ]);
  if (!trip) return c.json({ days: {} } satisfies TripWeather);
  // Only places from plans this person can see.
  const plans = all.filter((p) => !access.scope || planInParts({ ...p, partIds: tags.get(p.id) ?? [] }, access.parts));

  const days = new Set(plans.map((p) => p.day));
  if (trip.startDate) {
    const last = trip.endDate ?? trip.startDate;
    for (let d = trip.startDate; d <= last && days.size < MAX_DAYS; d = addDays(d, 1)) days.add(d);
  }
  const list = [...days].sort().slice(0, MAX_DAYS);
  const fallback = list.length && trip.destination ? await geocode(c.env, trip.destination).catch(() => null) : null;
  const places = dayPlaces(list, plans, fallback);
  const result: TripWeather = { days: await weatherForDays(places, todayIn(trip.timeZone)) };
  return c.json(result, 200, { "cache-control": "private, max-age=900" });
});
