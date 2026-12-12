import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itineraryItems } from "../../db/schema";
import { getDb } from "../db";
import { requireRole } from "../access";
import { checkItemOrder, parseItineraryItem } from "../validate";
import type { AppEnv } from "../env";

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
    return c.json(items);
  })

  .post("/:tripId/itinerary", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    await requireRole(db, tripId, email, "participant");
    const input = parseItineraryItem(await c.req.json(), false);
    checkItemOrder({ day: input.day!, startTime: input.startTime ?? null, endDay: input.endDay ?? null, endTime: input.endTime ?? null });
    const item = await db
      .insert(itineraryItems)
      .values({ id: crypto.randomUUID(), tripId, title: input.title!, day: input.day!, ...input, createdBy: email })
      .returning()
      .get();
    return c.json(item, 201);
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
    const input = parseItineraryItem(await c.req.json(), true);
    checkItemOrder({ ...existing, ...input });
    const item = await db
      .update(itineraryItems)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(eq(itineraryItems.id, itemId))
      .returning()
      .get();
    return c.json(item);
  })

  .delete("/:tripId/itinerary/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    await requireRole(db, tripId, c.get("email"), "participant");
    await db.delete(itineraryItems).where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)));
    return c.json({ ok: true });
  });
