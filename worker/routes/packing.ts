import { Hono } from "hono";
import { and, asc, eq, inArray, isNull, max, or } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { packingCategories, packingItems, packingLists, tripMembers, users } from "../../db/schema";
import { getDb, type DB } from "../db";
import { parseCategoryName, parseIdList, parsePackingItem, parsePartIds } from "../validate";
import { checkTagsInScope, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { mergeTags, taggedFor } from "../../shared/parts";
import type { AppEnv } from "../env";
import { categoryKey, comparePackingItems, type Role } from "../../shared/types";

/*
 * Who can do what:
 * - Shared list: everyone on the trip can see it; owners and participants can change it.
 * - Personal list: owners and participants each get one. Only that person and the
 *   trip's owners can see or change it.
 * - Items can be tagged with trip parts. People invited to only some parts see
 *   untagged shared items plus those tagged with their parts.
 * - Each list has its own categories, made up by whoever adds things to it.
 *   Anyone who can change the list can add, rename, reorder or delete them.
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

type Category = typeof packingCategories.$inferSelect;

async function listCategories(db: DB, listId: string): Promise<Category[]> {
  return db.select().from(packingCategories).where(eq(packingCategories.listId, listId)).orderBy(asc(packingCategories.position), asc(packingCategories.createdAt)).all();
}

/** The list's category with this name (ignoring case), made if it doesn't exist yet. */
async function findOrCreateCategory(db: DB, listId: string, name: string): Promise<Category> {
  const existing = await listCategories(db, listId);
  const match = existing.find((c) => categoryKey(c.name) === categoryKey(name));
  if (match) return match;
  if (existing.length >= 100) throw new HTTPException(400, { message: "That's a lot of categories. Tidy some up first." });
  const position = existing.reduce((m, c) => Math.max(m, c.position + 1), 0);
  return db.insert(packingCategories).values({ id: crypto.randomUUID(), listId, name, position }).returning().get();
}

/** Turns the categoryId/newCategory in an item body into a category id on this list. */
async function resolveCategory(db: DB, listId: string, input: { categoryId?: string | null; newCategory?: string }) {
  if (input.newCategory) return (await findOrCreateCategory(db, listId, input.newCategory)).id;
  if (!input.categoryId) return input.categoryId; // null (none) or undefined (unchanged)
  const cat = await db
    .select({ id: packingCategories.id })
    .from(packingCategories)
    .where(and(eq(packingCategories.id, input.categoryId), eq(packingCategories.listId, listId)))
    .get();
  if (!cat) throw new HTTPException(400, { message: "Unknown category" });
  return cat.id;
}

/** Position for something added to the end of a category. */
async function nextPosition(db: DB, listId: string, categoryId: string | null) {
  const row = await db
    .select({ top: max(packingItems.position) })
    .from(packingItems)
    .where(and(eq(packingItems.listId, listId), categoryId ? eq(packingItems.categoryId, categoryId) : isNull(packingItems.categoryId)))
    .get();
  return row?.top == null ? 0 : row.top + 1;
}

/** Loads a category the caller may change. */
async function loadCategory(db: DB, tripId: string, categoryId: string, email: string) {
  const category = await db.select().from(packingCategories).where(eq(packingCategories.id, categoryId)).get();
  if (!category) throw new HTTPException(404, { message: "Category not found" });
  const { list } = await loadList(db, tripId, category.listId, email, true);
  return { category, list };
}

/** Runs updates in D1 batches. */
async function runBatched(db: DB, statements: Parameters<DB["batch"]>[0][number][]) {
  for (let i = 0; i < statements.length; i += 50) {
    const chunk = statements.slice(i, i + 50);
    if (chunk.length) await db.batch(chunk as [typeof chunk[number], ...typeof chunk]);
  }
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
    const categories = ids.length
      ? await db
          .select()
          .from(packingCategories)
          .where(inArray(packingCategories.listId, ids))
          .orderBy(asc(packingCategories.position), asc(packingCategories.createdAt))
          .all()
      : [];

    const order = (l: List) => (l.ownerEmail === null ? 0 : l.ownerEmail === email ? 1 : 2);
    return c.json(
      visible
        .sort((a, b) => order(a.list) - order(b.list) || (a.list.ownerEmail ?? "").localeCompare(b.list.ownerEmail ?? ""))
        .map(({ list, ownerName }) => ({
          id: list.id,
          ownerEmail: list.ownerEmail,
          ownerName,
          canEdit: canChange(list, email, role),
          categories: categories.filter((k) => k.listId === list.id).map(({ id, name, position }) => ({ id, name, position })),
          items: items
            .filter((i) => i.listId === list.id)
            .map((i) => ({ ...i, partIds: tags.get(i.id) ?? [] }))
            .filter((i) => canSeeItem(list, access, i.partIds))
            .sort(comparePackingItems),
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
    const { newCategory: _n, categoryId: _c, ...fields } = input;
    const categoryId = (await resolveCategory(db, listId, input)) ?? null;
    const position = await nextPosition(db, listId, categoryId);
    const item = await db
      .insert(packingItems)
      .values({ id: crypto.randomUUID(), listId, ...fields, name: input.name!, categoryId, position, createdBy: email })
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
    const { newCategory: _n, categoryId: _c, ...fields } = input;
    const change: Partial<typeof packingItems.$inferInsert> = { ...fields };
    const categoryId = await resolveCategory(db, loaded.list.id, input);
    if (categoryId !== undefined && categoryId !== loaded.item.categoryId) {
      // Moving to another category puts it at the end there.
      change.categoryId = categoryId;
      change.position = await nextPosition(db, loaded.list.id, categoryId);
    }
    const item = Object.keys(change).length
      ? await db
          .update(packingItems)
          .set({ ...change, updatedAt: new Date().toISOString() })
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
  })

  /** Puts items into a category in this order, e.g. after dragging one. */
  .put("/:tripId/packing/lists/:listId/items/order", async (c) => {
    const db = getDb(c.env);
    const { tripId, listId } = c.req.param();
    const { list, access } = await loadList(db, tripId, listId, c.get("email"), true);
    const body = await c.req.json<Record<string, unknown>>();
    const ids = parseIdList(body.ids, "Items");
    const categoryId = (await resolveCategory(db, listId, { categoryId: (body.categoryId as string | null) ?? null })) ?? null;
    if (!ids.length) return c.json({ ok: true });
    const rows = await db.select({ id: packingItems.id }).from(packingItems).where(eq(packingItems.listId, listId)).all();
    const onList = new Set(rows.map((r) => r.id));
    const tags = list.ownerEmail === null && access.scope ? await tagsFor(db, tripId, "packing") : null;
    if (ids.some((id) => !onList.has(id) || (tags && !canSeeItem(list, access, tags.get(id) ?? [])))) {
      throw new HTTPException(400, { message: "Unknown item" });
    }
    const now = new Date().toISOString();
    await runBatched(
      db,
      ids.map((id, position) => db.update(packingItems).set({ categoryId, position, updatedAt: now }).where(eq(packingItems.id, id))),
    );
    return c.json({ ok: true });
  })

  .post("/:tripId/packing/lists/:listId/categories", async (c) => {
    const db = getDb(c.env);
    const { tripId, listId } = c.req.param();
    await loadList(db, tripId, listId, c.get("email"), true);
    const body = await c.req.json<Record<string, unknown>>();
    const { id, name, position } = await findOrCreateCategory(db, listId, parseCategoryName(body.name));
    return c.json({ id, name, position }, 201);
  })

  .put("/:tripId/packing/lists/:listId/categories/order", async (c) => {
    const db = getDb(c.env);
    const { tripId, listId } = c.req.param();
    await loadList(db, tripId, listId, c.get("email"), true);
    const body = await c.req.json<Record<string, unknown>>();
    const ids = parseIdList(body.ids, "Categories");
    const existing = await listCategories(db, listId);
    const known = new Set(existing.map((k) => k.id));
    if (ids.some((id) => !known.has(id))) throw new HTTPException(400, { message: "Unknown category" });
    // Anything left out keeps its relative order after the ones given.
    const order = [...ids, ...existing.map((k) => k.id).filter((id) => !ids.includes(id))];
    const now = new Date().toISOString();
    await runBatched(
      db,
      order.map((id, position) => db.update(packingCategories).set({ position, updatedAt: now }).where(eq(packingCategories.id, id))),
    );
    return c.json({ ok: true });
  })

  /** Renames a category. Renaming it to another category's name merges the two. */
  .patch("/:tripId/packing/categories/:categoryId", async (c) => {
    const db = getDb(c.env);
    const { tripId, categoryId } = c.req.param();
    const { category } = await loadCategory(db, tripId, categoryId, c.get("email"));
    const body = await c.req.json<Record<string, unknown>>();
    const name = parseCategoryName(body.name);
    const now = new Date().toISOString();
    const twin = (await listCategories(db, category.listId)).find((k) => k.id !== category.id && categoryKey(k.name) === categoryKey(name));
    if (twin) {
      const start = await nextPosition(db, category.listId, twin.id);
      const moving = await db
        .select({ id: packingItems.id })
        .from(packingItems)
        .where(eq(packingItems.categoryId, category.id))
        .orderBy(asc(packingItems.position), asc(packingItems.createdAt))
        .all();
      await runBatched(db, [
        ...moving.map((m, i) => db.update(packingItems).set({ categoryId: twin.id, position: start + i, updatedAt: now }).where(eq(packingItems.id, m.id))),
        db.delete(packingCategories).where(eq(packingCategories.id, category.id)),
      ]);
      return c.json({ id: twin.id, name: twin.name, position: twin.position, mergedFrom: category.id });
    }
    const updated = await db.update(packingCategories).set({ name, updatedAt: now }).where(eq(packingCategories.id, category.id)).returning().get();
    return c.json({ id: updated.id, name: updated.name, position: updated.position });
  })

  /** Deletes a category. Its items stay on the list with no category. */
  .delete("/:tripId/packing/categories/:categoryId", async (c) => {
    const db = getDb(c.env);
    const { tripId, categoryId } = c.req.param();
    const { category } = await loadCategory(db, tripId, categoryId, c.get("email"));
    const start = await nextPosition(db, category.listId, null);
    const moving = await db
      .select({ id: packingItems.id })
      .from(packingItems)
      .where(eq(packingItems.categoryId, category.id))
      .orderBy(asc(packingItems.position), asc(packingItems.createdAt))
      .all();
    const now = new Date().toISOString();
    await runBatched(db, [
      ...moving.map((m, i) => db.update(packingItems).set({ categoryId: null, position: start + i, updatedAt: now }).where(eq(packingItems.id, m.id))),
      db.delete(packingCategories).where(eq(packingCategories.id, category.id)),
    ]);
    return c.json({ ok: true });
  });
