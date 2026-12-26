import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itemExpenses, itineraryItems } from "../../db/schema";
import { getDb, type DB } from "../db";
import { parseCost, parsePartIds } from "../validate";
import { checkTagsInScope, clearTags, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { mergeTags, planInParts, taggedFor } from "../../shared/parts";
import type { Cost } from "../../shared/types";
import type { AppEnv } from "../env";

/*
 * Who can do what:
 * - Costs are for owners and participants ("costs:view"); followers get a 403.
 * - A cost either belongs to a plan or is an "extra" with no plan. Extras can be
 *   tagged with trip parts. People on only some parts see extras tagged with
 *   their parts (or untagged), and costs on plans they can see.
 * - Costs on plans are edited with the plan; this file edits any cost by id and
 *   adds extras. Deleting a plan keeps its costs as extras (see itinerary.ts).
 */

type Row = typeof itemExpenses.$inferSelect;

/** Every cost on the trip the caller may see, with its plan and part tags. */
async function loadCosts(db: DB, tripId: string, access: TripAccess): Promise<Cost[]> {
  const [rows, items, itemTags, costTags] = await Promise.all([
    db.select().from(itemExpenses).where(eq(itemExpenses.tripId, tripId)).orderBy(asc(itemExpenses.position), asc(itemExpenses.createdAt)).all(),
    db
      .select({ id: itineraryItems.id, title: itineraryItems.title, day: itineraryItems.day, endDay: itineraryItems.endDay, cancelled: itineraryItems.cancelled })
      .from(itineraryItems)
      .where(eq(itineraryItems.tripId, tripId))
      .all(),
    tagsFor(db, tripId, "itinerary"),
    tagsFor(db, tripId, "cost"),
  ]);
  const byId = new Map(items.map((i) => [i.id, i]));
  const out: Cost[] = [];
  for (const r of rows) {
    const item = r.itemId ? byId.get(r.itemId) : undefined;
    const partIds = r.itemId ? [] : (costTags.get(r.id) ?? []);
    if (access.scope) {
      const visible = item
        ? planInParts({ day: item.day, endDay: item.endDay, partIds: itemTags.get(item.id) ?? [] }, access.parts)
        : taggedFor(partIds, access.scope);
      if (!visible) continue;
    }
    out.push({ ...r, partIds, item: item ? { id: item.id, title: item.title, day: item.day, cancelled: item.cancelled } : null });
  }
  return out;
}

/** Loads a cost the caller may change. */
async function loadCost(db: DB, tripId: string, id: string, email: string) {
  const access = await tripAccess(db, tripId, email, "participant", "costs:view");
  const cost = (await loadCosts(db, tripId, access)).find((c) => c.id === id);
  if (!cost) throw new HTTPException(404, { message: "Cost not found" });
  return { access, cost };
}

export const costRoutes = new Hono<AppEnv>()
  .get("/:tripId/costs", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const access = await tripAccess(db, tripId, c.get("email"), "participant", "costs:view");
    return c.json(await loadCosts(db, tripId, access));
  })

  .post("/:tripId/costs", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant", "costs:view");
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseCost(body, false);
    const partIds = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    checkTagsInScope(partIds, access.scope);
    const row = await db
      .insert(itemExpenses)
      .values({ id: crypto.randomUUID(), tripId, itemId: null, createdBy: email, ...input } as Row)
      .returning()
      .get();
    if (partIds.length) await setTags(db, tripId, "cost", row.id, partIds);
    return c.json((await loadCosts(db, tripId, access)).find((x) => x.id === row.id), 201);
  })

  .patch("/:tripId/costs/:id", async (c) => {
    const db = getDb(c.env);
    const { tripId, id } = c.req.param();
    const { access, cost } = await loadCost(db, tripId, id, c.get("email"));
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseCost(body, true);
    if (Object.keys(input).length) await db.update(itemExpenses).set(input).where(and(eq(itemExpenses.id, id), eq(itemExpenses.tripId, tripId)));
    if ("partIds" in body && !cost.itemId) {
      const requested = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
      checkTagsInScope(requested, access.scope);
      await setTags(db, tripId, "cost", id, mergeTags(cost.partIds, requested, access.scope));
    }
    return c.json((await loadCosts(db, tripId, access)).find((x) => x.id === id));
  })

  .delete("/:tripId/costs/:id", async (c) => {
    const db = getDb(c.env);
    const { tripId, id } = c.req.param();
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant", "costs:view");
    const cost = (await loadCosts(db, tripId, access)).find((x) => x.id === id);
    if (!cost) return c.json({ ok: true });
    await clearTags(db, tripId, "cost", id);
    await db.delete(itemExpenses).where(and(eq(itemExpenses.id, id), eq(itemExpenses.tripId, tripId)));
    return c.json({ ok: true });
  });
