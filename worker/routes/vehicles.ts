import { Hono } from "hono";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itineraryItems, tripMembers, trips, vehicles } from "../../db/schema";
import { getDb } from "../db";
import { POWERTRAIN_LABELS } from "../../shared/travel";
import { VEHICLE_KINDS, type VehicleKind } from "../../shared/types";
import type { AppEnv } from "../env";

const bad = (message: string) => new HTTPException(400, { message });

function parseVehicle(body: unknown, partial: boolean) {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: Partial<typeof vehicles.$inferInsert> = {};
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
  if (!partial || "name" in b) {
    const name = str(b.name, 80);
    if (!name) throw bad("Give the vehicle a name");
    out.name = name;
  }
  if ("kind" in b) {
    if (!(typeof b.kind === "string" && b.kind in VEHICLE_KINDS)) throw bad("Unknown vehicle type");
    out.kind = b.kind as VehicleKind;
  }
  if ("powertrain" in b) {
    if (b.powertrain && !(typeof b.powertrain === "string" && b.powertrain in POWERTRAIN_LABELS)) throw bad("Unknown power type");
    out.powertrain = (b.powertrain as string) || null;
  }
  if ("notes" in b) out.notes = str(b.notes, 2000);
  if ("archived" in b) out.archived = !!b.archived;
  return out;
}

/** Your own vehicles. Only you can see and change them; trips just show their name. */
export const vehicleRoutes = new Hono<AppEnv>()
  .get("/", async (c) => {
    const db = getDb(c.env);
    const rows = await db
      .select()
      .from(vehicles)
      .where(eq(vehicles.ownerEmail, c.get("email")))
      .orderBy(asc(vehicles.archived), asc(vehicles.name))
      .all();
    return c.json(rows);
  })

  /** Vehicles available to pick on a trip: those owned by anyone on it. */
  .get("/for-trip/:tripId", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const me = await db
      .select({ role: tripMembers.role })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, c.get("email"))))
      .get();
    if (!me) throw new HTTPException(404, { message: "Trip not found" });
    // Only people who can edit plans pick vehicles.
    if (me.role === "follower") throw new HTTPException(403, { message: "You don't have permission to see that on this trip" });
    const rows = await db
      .select({ id: vehicles.id, name: vehicles.name, kind: vehicles.kind, powertrain: vehicles.powertrain, ownerEmail: vehicles.ownerEmail })
      .from(vehicles)
      .innerJoin(tripMembers, and(eq(tripMembers.email, vehicles.ownerEmail), eq(tripMembers.tripId, tripId)))
      .where(eq(vehicles.archived, false))
      .orderBy(asc(vehicles.name))
      .all();
    return c.json(rows);
  })

  .post("/", async (c) => {
    const db = getDb(c.env);
    const input = parseVehicle(await c.req.json(), false);
    const row = await db
      .insert(vehicles)
      .values({ id: crypto.randomUUID(), ownerEmail: c.get("email"), name: input.name!, ...input })
      .returning()
      .get();
    return c.json(row, 201);
  })

  .get("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    const vehicle = await db
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, id), eq(vehicles.ownerEmail, c.get("email"))))
      .get();
    if (!vehicle) throw new HTTPException(404, { message: "Vehicle not found" });
    const uses = await db
      .select({
        itemId: itineraryItems.id,
        tripId: trips.id,
        tripName: trips.name,
        day: itineraryItems.day,
        title: itineraryItems.title,
        mode: itineraryItems.mode,
        distanceKm: sql<number | null>`json_extract(${itineraryItems.details}, '$.distanceKm')`,
      })
      .from(itineraryItems)
      .innerJoin(trips, eq(trips.id, itineraryItems.tripId))
      .where(sql`json_extract(${itineraryItems.details}, '$.vehicleId') = ${id}`)
      .orderBy(desc(itineraryItems.day))
      .all();
    return c.json({ vehicle, uses });
  })

  .patch("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    const input = parseVehicle(await c.req.json(), true);
    const row = await db
      .update(vehicles)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(and(eq(vehicles.id, id), eq(vehicles.ownerEmail, c.get("email"))))
      .returning()
      .get();
    if (!row) throw new HTTPException(404, { message: "Vehicle not found" });
    return c.json(row);
  });
