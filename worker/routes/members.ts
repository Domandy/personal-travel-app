import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { tripMembers, trips, users } from "../../db/schema";
import { inviteEmail } from "../../shared/inviteEmail";
import type { Role } from "../../shared/types";
import { sendEmail, type EmailStatus } from "../email";
import { clearTags, setTagsStatements, tagsFor, tripAccess } from "../parts";
import { parsePartIds } from "../validate";
import type { PartScope } from "../../shared/parts";
import { getDb, type DB } from "../db";
import { requireRole } from "../access";
import { parseEmail, parseRole } from "../validate";
import type { AppEnv, Env } from "../env";

/** Emails someone a link to the trip, saying who invited them and as what. */
async function sendInvite(env: Env, db: DB, tripId: string, to: string, role: Role, from: string, origin: string): Promise<EmailStatus> {
  const [trip, inviter] = await Promise.all([
    db.select().from(trips).where(eq(trips.id, tripId)).get(),
    db.select({ name: users.name }).from(users).where(eq(users.email, from)).get(),
  ]);
  if (!trip) return "failed";
  const content = inviteEmail({
    tripName: trip.name,
    destination: trip.destination,
    startDate: trip.startDate,
    endDate: trip.endDate,
    color: trip.color,
    role,
    inviter: inviter?.name || from,
    to,
    url: `${origin}/trips/${tripId}`,
  });
  return sendEmail(env, { ...content, to, replyTo: from });
}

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
    const existing = await db
      .select({ email: tripMembers.email })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)))
      .get();
    await db.batch([
      db
        .insert(tripMembers)
        .values({ tripId, email, role, invitedBy: me })
        .onConflictDoUpdate({ target: [tripMembers.tripId, tripMembers.email], set: { role } }),
      ...setTagsStatements(db, tripId, "member", email, partIds),
    ]);
    // Only new people get an email; changing someone's role is silent.
    const emailStatus: EmailStatus | null =
      existing || email === me ? null : await sendInvite(c.env, db, tripId, email, role, me, new URL(c.req.url).origin);
    return c.json({ members: await listMembers(db, tripId), email: emailStatus }, 201);
  })

  /** Send the invite email again, e.g. if it went to spam. */
  .post("/:tripId/members/:email/invite", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = parseEmail(decodeURIComponent(c.req.param("email")));
    const me = c.get("email");
    await tripAccess(db, tripId, me, "owner");
    const member = await db
      .select({ role: tripMembers.role })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)))
      .get();
    if (!member) throw new HTTPException(404, { message: "They're not on this trip" });
    if (email === me) throw new HTTPException(400, { message: "You're already on this trip" });
    const status = await sendInvite(c.env, db, tripId, email, member.role, me, new URL(c.req.url).origin);
    if (status === "off") throw new HTTPException(503, { message: "Invite emails aren't set up yet. Copy the link instead." });
    if (status === "failed") throw new HTTPException(502, { message: "The email didn't send. Try again, or copy the link instead." });
    return c.json({ email: status });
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
