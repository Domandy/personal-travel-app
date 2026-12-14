import { Hono } from "hono";
import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { packingItems, packingLists, tripMembers, users } from "../../db/schema";
import { getDb, type DB } from "../db";
import { parsePackingItem, parsePartIds } from "../validate";
import { checkTagsInScope, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { mergeTags, taggedFor } from "../../shared/parts";
import type { AppEnv } from "../env";
import type { Role } from "../../shared/types";

/*
 * Who can do what:
 * - Shared list: everyone on the trip can see it; owners and participants can change it.
 * - Personal list: owners and participants each get one. Only that person and the
 *   trip's owners can see or change it.
 * - Items can be tagged with trip parts. People invited to only some parts see
 *   untagged shared items plus those tagged with their parts.
 */
const sharedListId = (tripId: string) => `${tripId}:shared`;
const personalListId = (tripId: string, email: string) => `${tripId}:${email}`;

type List = typeof packingLists.$inferSelect;

function canSee(list: List, email: string, role: Role) {
  return list.ownerEmail === null || list.ownerEmail === email || role === "owner";
}
function canChange(list: List, email: string, role: Role) {
  if (role === "follower") return false;
  return list.ownerEmail === null || list.ownerEmail === email || role === "owner";
}

async function ensureLists(db: DB, tripId: string, email: string, role: Role) {
  const rows: (typeof packingLists.$inferInsert)[] = [{ id: sharedListId(tripId), tripId, ownerEmail: null }];
  if (role !== "follower") rows.push({ id: personalListId(tripId, email), tripId, ownerEmail: email });
  await db.insert(packingLists).values(rows).onConflictDoNothing();
}

/** Shared items tagged only for parts someone isn't on are hidden from them. */
function canSeeItem(list: List, access: TripAccess, partIds: string[]) {
  return list.ownerEmail !== null || !access.scope || taggedFor(partIds, access.scope);
}

/** Loads a list and checks the caller may see (and optionally change) it. */
async function loadList(db: DB, tripId: string, listId: string, email: string, change: boolean) {
  const access = await tripAccess(db, tripId, email, "follower", "packing:view");
  const role = access.role;
  const list = await db
    .select()
    .from(packingLists)
    .where(and(eq(packingLists.id, listId), eq(packingLists.tripId, tripId)))
    .get();
  if (!list || !canSee(list, email, role)) throw new HTTPException(404, { message: "List not found" });
  if (change && !canChange(list, email, role)) {
    throw new HTTPException(403, { message: "You can't change this list" });
  }
  return { list, access };
}

async function loadItem(db: DB, tripId: string, itemId: string, email: string) {
  const item = await db.select().from(packingItems).where(eq(packingItems.id, itemId)).get();
  if (!item) throw new HTTPException(404, { message: "Item not found" });
  const { list, access } = await loadList(db, tripId, item.listId, email, true);
  const partIds = (await tagsFor(db, tripId, "packing", [itemId])).get(itemId) ?? [];
  if (!canSeeItem(list, access, partIds)) throw new HTTPException(404, { message: "Item not found" });
  return { item, list, access, partIds };
}

export const packingRoutes = new Hono<AppEnv>()
  .get("/:tripId/packing", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "follower", "packing:view");
    const role = access.role;
    await ensureLists(db, tripId, email, role);

    // Owners also get a personal list for every participant/owner, so they can help.
    if (role === "owner") {
      const people = await db
        .select({ email: tripMembers.email })
        .from(tripMembers)
        .where(and(eq(tripMembers.tripId, tripId), inArray(tripMembers.role, ["owner", "participant"])))
        .all();
      if (people.length) {
        await db
          .insert(packingLists)
          .values(people.map((p) => ({ id: personalListId(tripId, p.email), tripId, ownerEmail: p.email })))
          .onConflictDoNothing();
      }
    }

    const lists = await db
      .select({ list: packingLists, ownerName: users.name, memberRole: tripMembers.role })
      .from(packingLists)
      .leftJoin(users, eq(users.email, packingLists.ownerEmail))
      .leftJoin(tripMembers, and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, packingLists.ownerEmail)))
      .where(
        and(
          eq(packingLists.tripId, tripId),
          role === "owner" ? undefined : or(isNull(packingLists.ownerEmail), eq(packingLists.ownerEmail, email)),
        ),
      )
      .all();
    // Hide personal lists of people who have left or become followers.
    const visible = lists.filter((l) => l.list.ownerEmail === null || (l.memberRole && l.memberRole !== "follower"));
    const ids = visible.map((l) => l.list.id);
    const items = ids.length
      ? await db.select().from(packingItems).where(inArray(packingItems.listId, ids)).orderBy(asc(packingItems.createdAt)).all()
      : [];
    const tags = await tagsFor(db, tripId, "packing");

    const order = (l: List) => (l.ownerEmail === null ? 0 : l.ownerEmail === email ? 1 : 2);
    return c.json(
      visible
        .sort((a, b) => order(a.list) - order(b.list) || (a.list.ownerEmail ?? "").localeCompare(b.list.ownerEmail ?? ""))
        .map(({ list, ownerName }) => ({
          id: list.id,
          ownerEmail: list.ownerEmail,
          ownerName,
          canEdit: canChange(list, email, role),
          items: items
            .filter((i) => i.listId === list.id)
            .map((i) => ({ ...i, partIds: tags.get(i.id) ?? [] }))
            .filter((i) => canSeeItem(list, access, i.partIds)),
        })),
    );
  })

  .post("/:tripId/packing/lists/:listId/items", async (c) => {
    const db = getDb(c.env);
    const { tripId, listId } = c.req.param();
    const email = c.get("email");
    const { list, access } = await loadList(db, tripId, listId, email, true);
    const body = await c.req.json<Record<string, unknown>>();
    const input = parsePackingItem(body, false);
    const partIds = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    if (list.ownerEmail === null) checkTagsInScope(partIds, access.scope);
    const item = await db
      .insert(packingItems)
      .values({ id: crypto.randomUUID(), listId, name: input.name!, ...input, createdBy: email })
      .returning()
      .get();
    if (partIds.length) await setTags(db, tripId, "packing", item.id, partIds);
    return c.json({ ...item, partIds }, 201);
  })

  /** Unpack everything, e.g. before the trip home. */
  .post("/:tripId/packing/lists/:listId/unpack", async (c) => {
    const db = getDb(c.env);
    const { tripId, listId } = c.req.param();
    const { list, access } = await loadList(db, tripId, listId, c.get("email"), true);
    const now = new Date().toISOString();
    if (list.ownerEmail === null && access.scope) {
      // Only unpack what this person can see.
      const tags = await tagsFor(db, tripId, "packing");
      const items = await db.select({ id: packingItems.id }).from(packingItems).where(eq(packingItems.listId, listId)).all();
      const ids = items.filter((i) => canSeeItem(list, access, tags.get(i.id) ?? [])).map((i) => i.id);
      for (let i = 0; i < ids.length; i += 50) {
        await db.update(packingItems).set({ packed: false, updatedAt: now }).where(inArray(packingItems.id, ids.slice(i, i + 50)));
      }
    } else {
      await db.update(packingItems).set({ packed: false, updatedAt: now }).where(eq(packingItems.listId, listId));
    }
    return c.json({ ok: true });
  })

  .patch("/:tripId/packing/items/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    const loaded = await loadItem(db, tripId, itemId, c.get("email"));
    const body = await c.req.json<Record<string, unknown>>();
    const input = parsePackingItem(body, true);
    let partIds = loaded.partIds;
    if ("partIds" in body) {
      const requested = parsePartIds(body.partIds, loaded.access.allParts.map((p) => p.id));
      const shared = loaded.list.ownerEmail === null;
      if (shared) checkTagsInScope(requested, loaded.access.scope);
      partIds = shared ? mergeTags(loaded.partIds, requested, loaded.access.scope) : requested;
      await setTags(db, tripId, "packing", itemId, partIds);
    }
    const item = Object.keys(input).length
      ? await db
          .update(packingItems)
          .set({ ...input, updatedAt: new Date().toISOString() })
          .where(eq(packingItems.id, itemId))
          .returning()
          .get()
      : loaded.item;
    return c.json({ ...item, partIds });
  })

  .delete("/:tripId/packing/items/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    await loadItem(db, tripId, itemId, c.get("email"));
    await setTags(db, tripId, "packing", itemId, []);
    await db.delete(packingItems).where(eq(packingItems.id, itemId));
    return c.json({ ok: true });
  });
