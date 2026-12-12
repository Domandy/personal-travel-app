import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { trips, tripMembers } from "../../db/schema";
import { getDb } from "../db";
import { ownerEmails } from "../auth";
import { requireRole, roleOn } from "../access";
import { checkDateOrder, parseTrip } from "../validate";
import type { AppEnv } from "../env";

export const tripRoutes = new Hono<AppEnv>()
  /** All trips the caller is on, soonest first, with their role. */
  .get("/", async (c) => {
    const db = getDb(c.env);
    const rows = await db
      .select({ trip: trips, role: tripMembers.role })
      .from(tripMembers)
      .innerJoin(trips, eq(trips.id, tripMembers.tripId))
      .where(eq(tripMembers.email, c.get("email")))
      .orderBy(sql`${trips.startDate} is null`, trips.startDate, desc(trips.createdAt))
      .all();
    return c.json(rows.map((r) => ({ ...r.trip, role: r.role })));
  })

  .post("/", async (c) => {
    const email = c.get("email");
    if (!ownerEmails(c.env).has(email)) {
      throw new HTTPException(403, { message: "Only trip owners can create trips" });
    }
    const input = parseTrip(await c.req.json(), false);
    checkDateOrder(input.startDate, input.endDate);
    const db = getDb(c.env);
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    // Every owner email gets owner access to new trips (you and your partner).
    const owners = [...ownerEmails(c.env)];
    await db.batch([
      db.insert(trips).values({ id, name: input.name!, ...input, createdBy: email }),
      db.insert(tripMembers).values(
        owners.map((o) => ({ tripId: id, email: o, role: "owner" as const, invitedBy: email, joinedAt: o === email ? now : null })),
      ),
    ]);
    const trip = await db.select().from(trips).where(eq(trips.id, id)).get();
    return c.json({ ...trip!, role: "owner" }, 201);
  })

  .get("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    const email = c.get("email");
    const role = await roleOn(db, id, email);
    const trip = await db.select().from(trips).where(eq(trips.id, id)).get();
    if (!trip) throw new HTTPException(404, { message: "Trip not found" });
    // First visit counts as accepting the invite.
    await db
      .update(tripMembers)
      .set({ joinedAt: new Date().toISOString() })
      .where(and(eq(tripMembers.tripId, id), eq(tripMembers.email, email), sql`${tripMembers.joinedAt} is null`));
    return c.json({ ...trip, role });
  })

  .patch("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    const role = await requireRole(db, id, c.get("email"), "participant");
    const input = parseTrip(await c.req.json(), true);
    const existing = await db.select().from(trips).where(eq(trips.id, id)).get();
    if (!existing) throw new HTTPException(404, { message: "Trip not found" });
    checkDateOrder(input.startDate ?? existing.startDate, input.endDate ?? existing.endDate);
    const updated = await db
      .update(trips)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(eq(trips.id, id))
      .returning()
      .get();
    return c.json({ ...updated, role });
  })

  .post("/:id/archive", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    await requireRole(db, id, c.get("email"), "owner");
    const { archived } = await c.req.json<{ archived?: boolean }>();
    await db.update(trips).set({ archived: !!archived, updatedAt: new Date().toISOString() }).where(eq(trips.id, id));
    return c.json({ ok: true });
  })

  .delete("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    await requireRole(db, id, c.get("email"), "owner");
    await db.batch([db.delete(tripMembers).where(eq(tripMembers.tripId, id)), db.delete(trips).where(eq(trips.id, id))]);
    return c.json({ ok: true });
  });
