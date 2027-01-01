import { Hono } from "hono";
import { and, count, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { itineraryDocuments, itineraryItems } from "../../db/schema";
import { getDb, type DB } from "../db";
import { tagsFor, tripAccess, type TripAccess } from "../parts";
import { parseDocumentName } from "../validate";
import { planInParts } from "../../shared/parts";
import { MAX_DOCUMENTS_PER_PLAN, MAX_DOCUMENT_BYTES, WRONG_TYPE, fileNameFor, sniffDocument, type PlanDocument } from "../../shared/documents";
import { declaredLength, media, serve } from "./memories";
import type { AppEnv, Env } from "../env";

type Row = typeof itineraryDocuments.$inferSelect;

/** Under trips/<tripId>/ so deleting a trip clears these too (deleteTripMedia). */
const key = (d: Pick<Row, "tripId" | "id">) => `trips/${d.tripId}/documents/${d.id}`;

export const toDocument = ({ createdBy: _, ...d }: Row): PlanDocument => d;

/** Throws 404 unless the plan is on this trip and in the parts the caller can see. */
async function checkPlanVisible(db: DB, access: TripAccess, tripId: string, itemId: string) {
  const item = await db
    .select({ day: itineraryItems.day, endDay: itineraryItems.endDay })
    .from(itineraryItems)
    .where(and(eq(itineraryItems.id, itemId), eq(itineraryItems.tripId, tripId)))
    .get();
  const partIds = item && access.scope ? ((await tagsFor(db, tripId, "itinerary", [itemId])).get(itemId) ?? []) : [];
  if (!item || (access.scope && !planInParts({ ...item, partIds }, access.parts))) throw new HTTPException(404, { message: "Item not found" });
}

async function loadDocument(db: DB, access: TripAccess, tripId: string, itemId: string, docId: string): Promise<Row> {
  await checkPlanVisible(db, access, tripId, itemId);
  const row = await db
    .select()
    .from(itineraryDocuments)
    .where(and(eq(itineraryDocuments.id, docId), eq(itineraryDocuments.itemId, itemId), eq(itineraryDocuments.tripId, tripId)))
    .get();
  if (!row) throw new HTTPException(404, { message: "Document not found" });
  return row;
}

/** Removes the stored files for a plan's documents. Their rows go with the plan. */
export async function deletePlanFiles(env: Env, db: DB, itemId: string) {
  const rows = await db.select().from(itineraryDocuments).where(eq(itineraryDocuments.itemId, itemId)).all();
  if (rows.length) await media(env).delete(rows.map(key));
}

export const documentRoutes = new Hono<AppEnv>()
  /** Adds a document. The body is the file itself; its name is in the query. */
  .post("/:tripId/itinerary/:itemId/documents", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId } = c.req.param();
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant", "itinerary:edit");
    await checkPlanVisible(db, access, tripId, itemId);
    const name = parseDocumentName(c.req.query("name"));
    const bucket = media(c.env);
    declaredLength(c.req.raw, MAX_DOCUMENT_BYTES);
    const existing = await db.select({ n: count() }).from(itineraryDocuments).where(eq(itineraryDocuments.itemId, itemId)).get();
    if ((existing?.n ?? 0) >= MAX_DOCUMENTS_PER_PLAN) {
      throw new HTTPException(400, { message: `A plan can have up to ${MAX_DOCUMENTS_PER_PLAN} documents` });
    }
    const file = await c.req.arrayBuffer();
    const contentType = sniffDocument(new Uint8Array(file, 0, Math.min(file.byteLength, 1024)));
    if (!contentType) throw new HTTPException(415, { message: WRONG_TYPE });
    const doc = { id: crypto.randomUUID(), tripId, itemId, name, contentType, bytes: file.byteLength, createdBy: email };
    await bucket.put(key(doc), file, { httpMetadata: { contentType } });
    try {
      return c.json(toDocument(await db.insert(itineraryDocuments).values(doc).returning().get()), 201);
    } catch (e) {
      // Don't leave a file nobody can find, e.g. if the plan was deleted meanwhile.
      await bucket.delete(key(doc));
      throw e;
    }
  })

  .get("/:tripId/itinerary/:itemId/documents/:docId/file", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId, docId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "itinerary:details");
    const row = await loadDocument(db, access, tripId, itemId, docId);
    const res = await serve(c.env, c.req.raw, key(row));
    res.headers.set("x-content-type-options", "nosniff");
    res.headers.set("content-disposition", `inline; filename*=UTF-8''${encodeURIComponent(fileNameFor(row)).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16)}`)}`);
    return res;
  })

  .patch("/:tripId/itinerary/:itemId/documents/:docId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId, docId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant", "itinerary:edit");
    const row = await loadDocument(db, access, tripId, itemId, docId);
    const name = parseDocumentName((await c.req.json<Record<string, unknown>>()).name);
    const updated = await db.update(itineraryDocuments).set({ name }).where(eq(itineraryDocuments.id, row.id)).returning().get();
    return c.json(toDocument(updated));
  })

  .delete("/:tripId/itinerary/:itemId/documents/:docId", async (c) => {
    const db = getDb(c.env);
    const { tripId, itemId, docId } = c.req.param();
    const access = await tripAccess(db, tripId, c.get("email"), "participant", "itinerary:edit");
    const row = await loadDocument(db, access, tripId, itemId, docId);
    await media(c.env).delete(key(row));
    await db.delete(itineraryDocuments).where(eq(itineraryDocuments.id, row.id));
    return c.json({ ok: true });
  });
