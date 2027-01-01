import { Hono } from "hono";
import { and, asc, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itineraryItems, memories, trips } from "../../db/schema";
import { getDb, type DB } from "../db";
import { checkTagsInScope, clearTags, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { parseMemory, parsePartIds } from "../validate";
import { mergeTags, planInParts } from "../../shared/parts";
import { MAX_UPLOAD_BYTES, memoryInParts, planOnDay, timeIsUpload, type Memory } from "../../shared/memories";
import type { AppEnv, Env } from "../env";

type Row = typeof memories.$inferSelect;
type PlanRef = { id: string; day: string; endDay: string | null; partIds: string[] };

const MAX_THUMB_BYTES = 2 * 1024 * 1024;
const key = (m: Pick<Row, "tripId" | "id">, which: "full" | "thumb") => `trips/${m.tripId}/${m.id}/${which}`;
const notFound = () => new HTTPException(404, { message: "Memory not found" });

export function media(env: Env): R2Bucket {
  if (!env.MEDIA) throw new HTTPException(503, { message: "File storage isn't set up yet" });
  return env.MEDIA;
}

function toMemory(r: Row, partIds: string[]): Memory {
  return {
    id: r.id,
    tripId: r.tripId,
    kind: r.kind,
    day: r.day,
    takenTime: r.takenTime,
    itemId: r.itemId,
    text: r.text,
    contentType: r.contentType,
    bytes: r.bytes,
    width: r.width,
    height: r.height,
    durationSec: r.durationSec,
    hasThumb: r.hasThumb,
    createdBy: r.createdBy,
    createdAt: r.createdAt,
    partIds,
  };
}

/** Plans on the trip with their part tags, for visibility checks. */
async function plansById(db: DB, tripId: string): Promise<Map<string, PlanRef>> {
  const [rows, tags] = await Promise.all([
    db
      .select({ id: itineraryItems.id, day: itineraryItems.day, endDay: itineraryItems.endDay })
      .from(itineraryItems)
      .where(eq(itineraryItems.tripId, tripId))
      .all(),
    tagsFor(db, tripId, "itinerary"),
  ]);
  return new Map(rows.map((r) => [r.id, { ...r, partIds: tags.get(r.id) ?? [] }]));
}

const canSee = (access: TripAccess, m: Pick<Memory, "day" | "partIds">, plan: PlanRef | undefined) =>
  !access.scope || memoryInParts(m, plan, access.parts);

/** Loads one memory the caller can see, or throws 404. */
async function loadVisible(db: DB, access: TripAccess, tripId: string, memoryId: string) {
  const row = await db
    .select()
    .from(memories)
    .where(and(eq(memories.id, memoryId), eq(memories.tripId, tripId)))
    .get();
  if (!row) throw notFound();
  const partIds = (await tagsFor(db, tripId, "memory", [row.id])).get(row.id) ?? [];
  const plan = row.itemId ? (await plansById(db, tripId)).get(row.itemId) : undefined;
  if (!canSee(access, { day: row.day, partIds }, plan)) throw notFound();
  return { row, partIds, plan };
}

/** A memory may only point at a plan on the same trip that the caller can see. */
async function checkPlan(db: DB, access: TripAccess, tripId: string, itemId: string | null | undefined): Promise<PlanRef | undefined> {
  if (!itemId) return undefined;
  const plan = (await plansById(db, tripId)).get(itemId);
  if (!plan || (access.scope && !planInParts(plan, access.parts))) throw new HTTPException(400, { message: "That plan isn't on this trip" });
  return plan;
}

/** Streams a stored file, honouring Range requests so videos can seek (Safari needs this). */
export async function serve(env: Env, req: Request, objectKey: string) {
  const bucket = media(env);
  const range = req.headers.get("range");
  const obj = await bucket.get(objectKey, range ? { range: req.headers } : undefined);
  if (!obj) throw new HTTPException(404, { message: "File not found" });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("accept-ranges", "bytes");
  // Files never change under a key, but they're private to the trip.
  headers.set("cache-control", "private, max-age=31536000, immutable");
  const r = (obj as R2ObjectBody).range as { offset?: number; length?: number } | undefined;
  if (range && r && r.offset !== undefined) {
    const length = r.length ?? obj.size - r.offset;
    headers.set("content-range", `bytes ${r.offset}-${r.offset + length - 1}/${obj.size}`);
    headers.set("content-length", String(length));
    return new Response((obj as R2ObjectBody).body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response((obj as R2ObjectBody).body, { headers });
}

export function declaredLength(req: Request, max: number): number {
  const n = Number(req.headers.get("content-length"));
  if (!n || !Number.isFinite(n)) throw new HTTPException(411, { message: "Missing file size" });
  if (n > max) throw new HTTPException(413, { message: `That file is too big (max ${Math.round(max / 1024 / 1024)} MB)` });
  return n;
}

/** Deletes every stored file for a trip (used when a trip is deleted). */
export async function deleteTripMedia(env: Env, tripId: string) {
  if (!env.MEDIA) return;
  let cursor: string | undefined;
  do {
    const list = await env.MEDIA.list({ prefix: `trips/${tripId}/`, cursor });
    if (list.objects.length) await env.MEDIA.delete(list.objects.map((o) => o.key));
    cursor = list.truncated ? list.cursor : undefined;
  } while (cursor);
}

export const memoryRoutes = new Hono<AppEnv>()
  .get("/:tripId/memories", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "memories:view");
    const [rows, tags, plans] = await Promise.all([
      db
        .select()
        .from(memories)
        .where(and(eq(memories.tripId, tripId), eq(memories.ready, true)))
        .orderBy(asc(memories.day), asc(memories.takenTime), asc(memories.createdAt))
        .all(),
      tagsFor(db, tripId, "memory"),
      plansById(db, tripId),
    ]);
    const out = rows
      .map((r) => toMemory(r, tags.get(r.id) ?? []))
      .filter((m) => canSee(access, m, m.itemId ? plans.get(m.itemId) : undefined));
    return c.json(out);
  })

  /** Creates a note, or the record for a photo/video whose file is sent next with PUT …/file. */
  .post("/:tripId/memories", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant");
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseMemory(body, false);
    const partIds = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    checkTagsInScope(partIds, access.scope);
    const plan = await checkPlan(db, access, tripId, input.itemId);
    if (!canSee(access, { day: input.day!, partIds }, plan)) {
      throw new HTTPException(403, { message: "That day is outside the parts of the trip you're on" });
    }
    if (input.kind !== "note") media(c.env);
    const row = await db
      .insert(memories)
      .values({ id: crypto.randomUUID(), tripId, kind: input.kind!, day: input.day!, ...input, ready: input.kind === "note", createdBy: email })
      .returning()
      .get();
    if (partIds.length) await setTags(db, tripId, "memory", row.id, partIds);
    return c.json(toMemory(row, partIds), 201);
  })

  .put("/:tripId/memories/:memoryId/file", async (c) => {
    const db = getDb(c.env);
    const { tripId, memoryId } = c.req.param();
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant");
    const { row } = await loadVisible(db, access, tripId, memoryId);
    if (row.kind === "note") throw new HTTPException(400, { message: "Notes don't have files" });
    if (row.createdBy !== email || row.ready) throw new HTTPException(409, { message: "This file has already been uploaded" });
    const size = declaredLength(c.req.raw, MAX_UPLOAD_BYTES);
    if (!c.req.raw.body) throw new HTTPException(400, { message: "No file sent" });
    await media(c.env).put(key(row, "full"), c.req.raw.body, { httpMetadata: { contentType: row.contentType ?? "application/octet-stream" } });
    await db.update(memories).set({ ready: true, bytes: size, updatedAt: new Date().toISOString() }).where(eq(memories.id, row.id));
    return c.json({ ok: true });
  })

  .put("/:tripId/memories/:memoryId/thumb", async (c) => {
    const db = getDb(c.env);
    const { tripId, memoryId } = c.req.param();
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant");
    const { row } = await loadVisible(db, access, tripId, memoryId);
    if (row.kind === "note") throw new HTTPException(400, { message: "Notes don't have files" });
    if (row.createdBy !== email) throw new HTTPException(403, { message: "Only the person who added it can change its picture" });
    declaredLength(c.req.raw, MAX_THUMB_BYTES);
    const type = c.req.header("content-type") ?? "";
    if (!/^image\/(jpeg|webp|png)$/.test(type)) throw new HTTPException(400, { message: "Thumbnails must be JPEG, WebP or PNG" });
    if (!c.req.raw.body) throw new HTTPException(400, { message: "No file sent" });
    await media(c.env).put(key(row, "thumb"), c.req.raw.body, { httpMetadata: { contentType: type } });
    await db.update(memories).set({ hasThumb: true, updatedAt: new Date().toISOString() }).where(eq(memories.id, row.id));
    return c.json({ ok: true });
  })

  .get("/:tripId/memories/:memoryId/:which{full|thumb}", async (c) => {
    const db = getDb(c.env);
    const { tripId, memoryId, which } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "memories:view");
    const { row } = await loadVisible(db, access, tripId, memoryId);
    if (row.kind === "note") throw notFound();
    return serve(c.env, c.req.raw, key(row, which === "thumb" && row.hasThumb ? "thumb" : "full"));
  })

  .patch("/:tripId/memories/:memoryId", async (c) => {
    const db = getDb(c.env);
    const { tripId, memoryId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant");
    const { row, partIds: oldTags, plan: oldPlan } = await loadVisible(db, access, tripId, memoryId);
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseMemory(body, true, row.kind);
    let partIds = oldTags;
    if ("partIds" in body) {
      const requested = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
      checkTagsInScope(requested, access.scope);
      partIds = mergeTags(oldTags, requested, access.scope);
    }
    if (input.day && input.day !== row.day) {
      // Moving day leaves behind a plan that isn't on the new day, and a time that was only ever the upload time.
      if (!("itemId" in input) && oldPlan && !planOnDay(oldPlan, input.day)) input.itemId = null;
      if (!("takenTime" in input) && row.kind !== "note") {
        const trip = await db.select({ timeZone: trips.timeZone }).from(trips).where(eq(trips.id, tripId)).get();
        if (timeIsUpload(row, trip?.timeZone ?? null)) input.takenTime = null;
      }
    }
    const itemId = "itemId" in input ? input.itemId : row.itemId;
    const plan = await checkPlan(db, access, tripId, itemId);
    if (!canSee(access, { day: input.day ?? row.day, partIds }, plan)) {
      throw new HTTPException(403, { message: "That would move it outside the parts of the trip you're on" });
    }
    const updated = await db
      .update(memories)
      .set({ ...input, updatedAt: new Date().toISOString() })
      .where(eq(memories.id, row.id))
      .returning()
      .get();
    if ("partIds" in body) await setTags(db, tripId, "memory", row.id, partIds);
    return c.json(toMemory(updated, partIds));
  })

  .delete("/:tripId/memories/:memoryId", async (c) => {
    const db = getDb(c.env);
    const { tripId, memoryId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant");
    const { row } = await loadVisible(db, access, tripId, memoryId);
    if (row.kind !== "note" && c.env.MEDIA) await c.env.MEDIA.delete([key(row, "full"), key(row, "thumb")]);
    await clearTags(db, tripId, "memory", row.id);
    await db.delete(memories).where(eq(memories.id, row.id));
    return c.json({ ok: true });
  });
