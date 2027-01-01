import { Hono } from "hono";
import { and, asc, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itemExpenses, itineraryDocuments, itineraryItems, tripMembers, vehicles } from "../../db/schema";
import { getDb, type DB } from "../db";
import { checkItemOrder, parseExpenses, parseItineraryItem, parsePartIds, resolveTravel } from "../validate";
import { checkTagsInScope, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { mergeTags, planInParts } from "../../shared/parts";
import type { AppEnv } from "../env";
import { deletePlanFiles, toDocument } from "./documents";
import { redactPlan } from "../../shared/permissions";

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

async function replaceExpenses(db: DB, tripId: string, itemId: string, raw: unknown) {
  const list = parseExpenses(raw);
  const del = db.delete(itemExpenses).where(eq(itemExpenses.itemId, itemId));
  if (!list.length) return void (await del);
  await db.batch([
    del,
    db.insert(itemExpenses).values(list.map((e, i) => ({ id: crypto.randomUUID(), tripId, itemId, position: i, ...e }))),
  ]);
}

/** People on only some parts can see and change plans in those parts. */
function canSeePlan(access: TripAccess, plan: { day: string; endDay: string | null; partIds: string[] }) {
  return !access.scope || planInParts(plan, access.parts);
}

const notVisible = () => new HTTPException(403, { message: "That plan would be outside the parts of the trip you're on" });

/** Adds vehicle names, costs, documents and parts to plans. */
async function withVehicles(db: DB, items: Item[], tags?: Map<string, string[]>) {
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
  // By trip rather than by plan: D1 limits how many ids a query can carry.
  const docs = items.length
    ? await db.select().from(itineraryDocuments).where(eq(itineraryDocuments.tripId, items[0].tripId)).orderBy(asc(itineraryDocuments.createdAt)).all()
    : [];
  const partTags = tags ?? (items.length ? await tagsFor(db, items[0].tripId, "itinerary", items.map((i) => i.id)) : new Map<string, string[]>());
  return items.map((i) => ({
    ...i,
    partIds: partTags.get(i.id) ?? [],
    vehicle: byId.get(i.details?.vehicleId as string) ?? null,
    expenses: costs.filter((c) => c.itemId === i.id),
    documents: docs.filter((d) => d.itemId === i.id).map(toDocument),
  }));
}

export const itineraryRoutes = new Hono<AppEnv>()
  .get("/:tripId/itinerary", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "itinerary:view");
    const all = await db
      .select()
      .from(itineraryItems)
      .where(eq(itineraryItems.tripId, tripId))
      .orderBy(asc(itineraryItems.day), asc(itineraryItems.startTime), asc(itineraryItems.createdAt))
      .all();
    const tags = await tagsFor(db, tripId, "itinerary");
    const items = all.filter((i) => canSeePlan(access, { ...i, partIds: tags.get(i.id) ?? [] }));
    return c.json((await withVehicles(db, items, tags)).map((i) => redactPlan(i, access.permissions)));
  })

  .post("/:tripId/itinerary", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant");
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseItineraryItem(body, false);
    checkItemOrder({ type: input.type ?? "activity", day: input.day!, startTime: input.startTime ?? null, endDay: input.endDay ?? null, endTime: input.endTime ?? null });
    const partIds = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    checkTagsInScope(partIds, access.scope);
    if (!canSeePlan(access, { day: input.day!, endDay: input.endDay ?? null, partIds })) throw notVisible();
    const travel = resolveTravel(input.type ?? "activity", input.mode, body.details);
    await checkVehicle(db, tripId, travel.details);
    const item = await db
      .insert(itineraryItems)
      .values({ id: crypto.randomUUID(), tripId, title: input.title!, day: input.day!, ...input, ...travel, createdBy: email })
      .returning()
      .get();
    if ("expenses" in body) await replaceExpenses(db, tripId, item.id, body.expenses);
    if (partIds.length) await setTags(db, tripId, "itinerary", item.id, partIds);
    return c.json((await withVehicles(db, [item]))[0], 201);
  })

  .patch("/:tripId/itinerary/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant");
    const existing = await db
      .select()
      .from(itineraryItems)
      .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
      .get();
    if (!existing) throw new HTTPException(404, { message: "Item not found" });
    const oldTags = (await tagsFor(db, tripId, "itinerary", [itemId])).get(itemId) ?? [];
    if (!canSeePlan(access, { ...existing, partIds: oldTags })) throw new HTTPException(404, { message: "Item not found" });
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseItineraryItem(body, true);
    checkItemOrder({ ...existing, ...input });
    let partIds = oldTags;
    if ("partIds" in body) {
      const requested = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
      checkTagsInScope(requested, access.scope);
      partIds = mergeTags(oldTags, requested, access.scope);
    }
    const merged = { ...existing, ...input };
    if (!canSeePlan(access, { day: merged.day, endDay: merged.endDay ?? null, partIds })) throw notVisible();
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
    if ("expenses" in body) await replaceExpenses(db, tripId, item.id, body.expenses);
    if ("partIds" in body) await setTags(db, tripId, "itinerary", item.id, partIds);
    return c.json((await withVehicles(db, [item]))[0]);
  })

  .delete("/:tripId/itinerary/:itemId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant");
    const existing = await db
      .select()
      .from(itineraryItems)
      .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
      .get();
    if (!existing) return c.json({ ok: true });
    const tags = (await tagsFor(db, tripId, "itinerary", [itemId])).get(itemId) ?? [];
    if (!canSeePlan(access, { ...existing, partIds: tags })) throw new HTTPException(404, { message: "Item not found" });
    // Costs outlive their plan unless the caller says otherwise: by default they
    // become extra costs, named after the plan so they're still recognisable.
    const costs = c.req.query("costs") === "delete" ? "delete" : "keep";
    if (costs === "delete") {
      await db.delete(itemExpenses).where(eq(itemExpenses.itemId, itemId));
    } else {
      const own = await db.select().from(itemExpenses).where(eq(itemExpenses.itemId, itemId)).all();
      for (const e of own) {
        await db
          .update(itemExpenses)
          .set({ itemId: null, label: e.label ?? existing.title, incurredOn: e.incurredOn ?? existing.day })
          .where(eq(itemExpenses.id, e.id));
        // Keep who can see it: an extra from a plan in one part stays in that part.
        if (tags.length) await setTags(db, tripId, "cost", e.id, tags);
      }
    }
    await deletePlanFiles(c.env, db, itemId);
    await setTags(db, tripId, "itinerary", itemId, []);
    await db.delete(itineraryItems).where(eq(itineraryItems.id, itemId));
    return c.json({ ok: true });
  });
