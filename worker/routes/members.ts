import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { tripMembers, users } from "../../db/schema";
import { getDb, type DB } from "../db";
import { requireRole } from "../access";
import { parseEmail, parseRole } from "../validate";
import type { AppEnv } from "../env";

async function listMembers(db: DB, tripId: string) {
  const rows = await db
    .select({
      email: tripMembers.email,
      role: tripMembers.role,
      invitedBy: tripMembers.invitedBy,
      invitedAt: tripMembers.invitedAt,
      joinedAt: tripMembers.joinedAt,
      name: users.name,
    })
    .from(tripMembers)
    .leftJoin(users, eq(users.email, tripMembers.email))
    .where(eq(tripMembers.tripId, tripId))
    .all();
  const order = { owner: 0, participant: 1, follower: 2 };
  return rows.sort((a, b) => order[a.role] - order[b.role] || a.email.localeCompare(b.email));
}

async function ensureAnotherOwner(db: DB, tripId: string, email: string) {
  const owners = await db
    .select({ email: tripMembers.email })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.role, "owner")))
    .all();
  if (owners.length === 1 && owners[0].email === email) {
    throw new HTTPException(400, { message: "A trip needs at least one owner" });
  }
}

export const memberRoutes = new Hono<AppEnv>()
  .get("/:tripId/members", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    await requireRole(db, tripId, c.get("email"), "follower");
    return c.json(await listMembers(db, tripId));
  })

  /** Invite someone. If they're already on the trip, their role is updated. */
  .post("/:tripId/members", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const me = c.get("email");
    await requireRole(db, tripId, me, "owner");
    const body = await c.req.json<{ email?: unknown; role?: unknown }>();
    const email = parseEmail(body.email);
    const role = parseRole(body.role);
    await db
      .insert(tripMembers)
      .values({ tripId, email, role, invitedBy: me })
      .onConflictDoUpdate({ target: [tripMembers.tripId, tripMembers.email], set: { role } });
    return c.json(await listMembers(db, tripId), 201);
  })

  .patch("/:tripId/members/:email", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = parseEmail(decodeURIComponent(c.req.param("email")));
    await requireRole(db, tripId, c.get("email"), "owner");
    const role = parseRole((await c.req.json<{ role?: unknown }>()).role);
    if (role !== "owner") await ensureAnotherOwner(db, tripId, email);
    await db
      .update(tripMembers)
      .set({ role })
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)));
    return c.json(await listMembers(db, tripId));
  })

  .delete("/:tripId/members/:email", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = parseEmail(decodeURIComponent(c.req.param("email")));
    const me = c.get("email");
    // Owners can remove anyone; anyone can remove themselves.
    if (email !== me) await requireRole(db, tripId, me, "owner");
    await ensureAnotherOwner(db, tripId, email);
    await db.delete(tripMembers).where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)));
    return c.json({ ok: true });
  });
