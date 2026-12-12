import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itemExpenses, itineraryItems, tripMembers, vehicles } from "../../db/schema";
import { getDb, type DB } from "../db";
import { requireRole } from "../access";
import { checkItemOrder, parseExpenses, parseItineraryItem, resolveTravel } from "../validate";
import type { AppEnv } from "../env";

type Item = typeof itineraryItems.$inferSelect;

/** A plan may only point at a vehicle owned by someone on the trip. */
async function checkVehicle(db: DB, tripId: string, details: Record<string, unknown> | null) {
  const id = details?.vehicleId;
  if (!id) return;
  const row = await db
    .select({ id: vehicles.id })
    .from(vehicles)
    .innerJoin(tripMembers, and(eq(tripMembers.email, vehicles.ownerEmail), eq(tripMembers.tripId, tripId)))
    .where(eq(vehicles.id, String(id)))
    .get();
  if (!row) throw new HTTPException(400, { message: "That vehicle isn't available on this trip" });
}

async function replaceExpenses(db: DB, itemId: string, raw: unknown) {
  const list = parseExpenses(raw);
  const del = db.delete(itemExpenses).where(eq(itemExpenses.itemId, itemId));
  if (!list.length) return void (await del);
  await db.batch([
    del,
    db.insert(itemExpenses).values(list.map((e, i) => ({ id: crypto.randomUUID(), itemId, position: i, ...e }))),
  ]);
}

/** Adds vehicle names and costs to plans. */
async function withVehicles(db: DB, items: Item[]) {
  const ids = [...new Set(items.map((i) => i.details?.vehicleId).filter((v): v is string => typeof v === "string"))];
  const found = ids.length
    ? await db
        .select({ id: vehicles.id, name: vehicles.name, kind: vehicles.kind, powertrain: vehicles.powertrain, ownerEmail: vehicles.ownerEmail })
        .from(vehicles)
        .where(inArray(vehicles.id, ids))
        .all()
    : [];
  const byId = new Map(found.map((v) => [v.id, v]));
  const itemIds = items.map((i) => i.id);
  const costs = itemIds.length
    ? await db.select().from(itemExpenses).where(inArray(itemExpenses.itemId, itemIds)).orderBy(asc(itemExpenses.position)).all()
    : [];
  return items.map((i) => ({
    ...i,
    vehicle: byId.get(i.details?.vehicleId as string) ?? null,
    expenses: costs.filter((c) => c.itemId === i.id),
  }));
}

export const itineraryRoutes = new Hono<AppEnv>()
  .get("/:tripId/itinerary", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    await requireRole(db, tripId, c.get("email"), "follower");
    const items = await db
      .select()
      .from(itineraryItems)
      .where(eq(itineraryItems.tripId, tripId))
      .orderBy(asc(itineraryItems.day), asc(itineraryItems.startTime), asc(itineraryItems.createdAt))
      .all();
    return c.json(await withVehicles(db, items));
  })

  .post("/:tripId/itinerary", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    await requireRole(db, tripId, email, "participant");
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseItineraryItem(body, false);
    checkItemOrder({ day: input.day!, startTime: input.startTime ?? null, endDay: input.endDay ?? null, endTime: input.endTime ?? null });
    const travel = resolveTravel(input.type ?? "activity", input.mode, body.details);
    await checkVehicle(db, tripId, travel.details);
    const item = await db
      .insert(itineraryItems)
      .values({ id: crypto.randomUUID(), tripId, title: input.title!, day: input.day!, ...input, ...travel, createdBy: email })
      .returning()
      .get();
    if ("expenses" in body) await replaceExpenses(db, item.id, body.expenses);
    return c.json((await withVehicles(db, [item]))[0], 201);
  })

  .patch("/:tripId/itinerary/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    await requireRole(db, tripId, c.get("email"), "participant");
    const existing = await db
      .select()
      .from(itineraryItems)
      .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
      .get();
    if (!existing) throw new HTTPException(404, { message: "Item not found" });
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseItineraryItem(body, true);
    checkItemOrder({ ...existing, ...input });
    const travel = resolveTravel(
      input.type ?? existing.type,
      "mode" in input ? input.mode : existing.mode,
      "details" in body ? body.details : existing.details,
    );
    await checkVehicle(db, tripId, travel.details);
    const item = await db
      .update(itineraryItems)
      .set({ ...input, ...travel, updatedAt: new Date().toISOString() })
      .where(eq(itineraryItems.id, itemId))
      .returning()
      .get();
    if ("expenses" in body) await replaceExpenses(db, item.id, body.expenses);
    return c.json((await withVehicles(db, [item]))[0]);
  })

  .delete("/:tripId/itinerary/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    await requireRole(db, tripId, c.get("email"), "participant");
    await db.delete(itineraryItems).where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)));
    return c.json({ ok: true });
  });
