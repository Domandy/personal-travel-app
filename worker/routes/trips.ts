import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { partTags, trips, tripMembers, tripParts } from "../../db/schema";
import { getDb } from "../db";
import { ownerEmails } from "../auth";
import { requireRole } from "../access";
import { checkDateOrder, checkPartDates, parsePart, parseTrip } from "../validate";
import { requireWholeTrip, tripAccess } from "../parts";
import { partsSpan } from "../../shared/parts";
import { deleteTripMedia } from "./memories";
import type { AppEnv } from "../env";
import { permissionsFor } from "../../shared/permissions";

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
    // People on only some parts see those parts' dates.
    const scoped = await db
      .select({ tripId: tripParts.tripId, startDate: tripParts.startDate, endDate: tripParts.endDate })
      .from(partTags)
      .innerJoin(tripParts, eq(tripParts.id, partTags.partId))
      .where(and(eq(partTags.subjectType, "member"), eq(partTags.subjectId, c.get("email"))))
      .all();
    return c.json(
      rows.map((r) => {
        const mine = r.role === "owner" ? [] : scoped.filter((p) => p.tripId === r.trip.id);
        const canSeeNotes = permissionsFor(r.role, r.trip).includes("itinerary:details");
        return { ...r.trip, ...(canSeeNotes ? {} : { notes: null }), ...(mine.length ? partsSpan(mine) : {}), role: r.role };
      }),
    );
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
    const access = await tripAccess(db, id, email);
    const trip = await db.select().from(trips).where(eq(trips.id, id)).get();
    if (!trip) throw new HTTPException(404, { message: "Trip not found" });
    // First visit counts as accepting the invite.
    await db
      .update(tripMembers)
      .set({ joinedAt: new Date().toISOString() })
      .where(and(eq(tripMembers.tripId, id), eq(tripMembers.email, email), sql`${tripMembers.joinedAt} is null`));
    return c.json({
      ...trip,
      ...(access.permissions.includes("itinerary:details") ? {} : { notes: null }),
      ...(access.scope ? partsSpan(access.parts) : {}),
      role: access.role,
      parts: access.parts,
      partScope: access.scope,
      permissions: access.permissions,
    });
  })

  .patch("/:id", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    const access = await tripAccess(db, id, c.get("email"), "participant");
    requireWholeTrip(access);
    const role = access.role;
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

  /** What followers can see beyond the itinerary overview. Owners only. */
  .put("/:id/sharing", async (c) => {
    const db = getDb(c.env);
    const id = c.req.param("id");
    await requireRole(db, id, c.get("email"), "owner");
    const body = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
    if (typeof body.followersSeeMemories !== "boolean") throw new HTTPException(400, { message: "followersSeeMemories must be true or false" });
    await db
      .update(trips)
      .set({ followersSeeMemories: body.followersSeeMemories, updatedAt: new Date().toISOString() })
      .where(eq(trips.id, id));
    return c.json({ ok: true });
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
    await deleteTripMedia(c.env, id);
    await db.batch([db.delete(tripMembers).where(eq(tripMembers.tripId, id)), db.delete(trips).where(eq(trips.id, id))]);
    return c.json({ ok: true });
  })

  /* Trip parts. Owners manage them in trip settings. */
  .post("/:id/parts", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("id");
    await requireRole(db, tripId, c.get("email"), "owner");
    const input = parsePart(await c.req.json(), false);
    checkPartDates(input.startDate!, input.endDate!);
    const part = await db
      .insert(tripParts)
      .values({ id: crypto.randomUUID(), tripId, name: input.name!, startDate: input.startDate!, endDate: input.endDate!, color: input.color ?? "leaf" })
      .returning()
      .get();
    return c.json(part, 201);
  })

  .patch("/:id/parts/:partId", async (c) => {
    const db = getDb(c.env);
    const { id: tripId, partId } = c.req.param();
    await requireRole(db, tripId, c.get("email"), "owner");
    const existing = await db.select().from(tripParts).where(and(eq(tripParts.id, partId), eq(tripParts.tripId, tripId))).get();
    if (!existing) throw new HTTPException(404, { message: "Part not found" });
    const input = parsePart(await c.req.json(), true);
    checkPartDates(input.startDate ?? existing.startDate, input.endDate ?? existing.endDate);
    const part = await db
      .update(tripParts)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(eq(tripParts.id, partId))
      .returning()
      .get();
    return c.json(part);
  })

  .delete("/:id/parts/:partId", async (c) => {
    const db = getDb(c.env);
    const { id: tripId, partId } = c.req.param();
    await requireRole(db, tripId, c.get("email"), "owner");
    // Someone invited to only this part would otherwise end up on the whole trip.
    const memberTags = await db
      .select({ email: partTags.subjectId, partId: partTags.partId })
      .from(partTags)
      .where(and(eq(partTags.tripId, tripId), eq(partTags.subjectType, "member")))
      .all();
    const stranded = [...new Set(memberTags.filter((t) => t.partId === partId).map((t) => t.email))].filter(
      (email) => !memberTags.some((t) => t.email === email && t.partId !== partId),
    );
    if (stranded.length) {
      throw new HTTPException(409, {
        message: `${stranded.join(", ")} ${stranded.length === 1 ? "is" : "are"} only on this part. Remove them or add them to another part first.`,
      });
    }
    await db.delete(tripParts).where(and(eq(tripParts.id, partId), eq(tripParts.tripId, tripId)));
    return c.json({ ok: true });
  });
