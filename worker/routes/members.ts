import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { tripMembers, users } from "../../db/schema";
import { clearTags, setTagsStatements, tagsFor, tripAccess } from "../parts";
import { parsePartIds } from "../validate";
import type { PartScope } from "../../shared/parts";
import { getDb, type DB } from "../db";
import { requireRole } from "../access";
import { parseEmail, parseRole } from "../validate";
import type { AppEnv } from "../env";

/** Everyone on the trip with their parts. People on only some parts see whole-trip people and those sharing a part. */
async function listMembers(db: DB, tripId: string, viewerScope: PartScope = null) {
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
  const tags = await tagsFor(db, tripId, "member");
  const order = { owner: 0, participant: 1, follower: 2 };
  return rows
    .map((r) => ({ ...r, partIds: r.role === "owner" ? [] : (tags.get(r.email) ?? []) }))
    .filter((r) => !viewerScope || r.partIds.length === 0 || r.partIds.some((id) => viewerScope.includes(id)))
    .sort((a, b) => order[a.role] - order[b.role] || a.email.localeCompare(b.email));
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
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "people:view");
    return c.json(await listMembers(db, tripId, access.scope));
  })

  /** Invite someone. If they're already on the trip, their role is updated. */
  .post("/:tripId/members", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const me = c.get("email");
    const access = await tripAccess(db, tripId, me, "owner");
    const body = await c.req.json<{ email?: unknown; role?: unknown; partIds?: unknown }>();
    const email = parseEmail(body.email);
    const role = parseRole(body.role);
    // Owners always see the whole trip.
    const partIds = role === "owner" ? [] : parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    await db.batch([
      db
        .insert(tripMembers)
        .values({ tripId, email, role, invitedBy: me })
        .onConflictDoUpdate({ target: [tripMembers.tripId, tripMembers.email], set: { role } }),
      ...setTagsStatements(db, tripId, "member", email, partIds),
    ]);
    return c.json(await listMembers(db, tripId), 201);
  })

  .patch("/:tripId/members/:email", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = parseEmail(decodeURIComponent(c.req.param("email")));
    const access = await tripAccess(db, tripId, c.get("email"), "owner");
    const body = await c.req.json<{ role?: unknown; partIds?: unknown }>();
    const existing = await db
      .select({ role: tripMembers.role })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)))
      .get();
    if (!existing) throw new HTTPException(404, { message: "They're not on this trip" });
    const role = "role" in body ? parseRole(body.role) : existing.role;
    if (role !== "owner") await ensureAnotherOwner(db, tripId, email);
    await db.update(tripMembers).set({ role }).where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)));
    if (role === "owner") await clearTags(db, tripId, "member", email);
    else if ("partIds" in body) {
      const [first, ...rest] = setTagsStatements(db, tripId, "member", email, parsePartIds(body.partIds, access.allParts.map((p) => p.id)));
      await db.batch([first, ...rest]);
    }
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
    await db.batch([
      db.delete(tripMembers).where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email))),
      ...setTagsStatements(db, tripId, "member", email, []),
    ]);
    return c.json({ ok: true });
  });
