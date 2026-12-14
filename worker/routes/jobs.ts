import { Hono } from "hono";
import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { jobs, tripMembers } from "../../db/schema";
import { getDb, type DB } from "../db";
import { parseJob, parsePartIds } from "../validate";
import { checkTagsInScope, clearTags, setTags, tagsFor, tripAccess, type TripAccess } from "../parts";
import { mergeTags, taggedFor } from "../../shared/parts";
import { compareJobs } from "../../shared/types";
import type { AppEnv } from "../env";

/*
 * Who can do what:
 * - Everyone on the trip can see its jobs; owners and participants can change them.
 * - Jobs can be tagged with trip parts. People invited to only some parts see
 *   untagged jobs plus those tagged with their parts.
 * - A job can be assigned to any owner or participant on the trip.
 */

type Row = typeof jobs.$inferSelect;

const canSeeJob = (access: TripAccess, partIds: string[]) => !access.scope || taggedFor(partIds, access.scope);

async function checkAssignee(db: DB, tripId: string, email: string | null | undefined) {
  if (!email) return;
  const member = await db
    .select({ role: tripMembers.role })
    .from(tripMembers)
    .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)))
    .get();
  if (!member || member.role === "follower") throw new HTTPException(400, { message: "Jobs can only go to owners and participants on this trip" });
}

/** Loads a job the caller can see, checking they may change it. */
async function loadJob(db: DB, tripId: string, jobId: string, email: string) {
  const access = await tripAccess(db, tripId, email, "participant");
  const job = await db.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.tripId, tripId))).get();
  if (!job) throw new HTTPException(404, { message: "Job not found" });
  const partIds = (await tagsFor(db, tripId, "job", [jobId])).get(jobId) ?? [];
  if (!canSeeJob(access, partIds)) throw new HTTPException(404, { message: "Job not found" });
  return { job, access, partIds };
}

/** Marks who ticked a job off and when; clears it when reopened. */
function doneFields(input: { done?: boolean }, before: Row | null, email: string) {
  if (input.done === undefined || (before && before.done === input.done)) return {};
  return input.done ? { doneBy: email, doneAt: new Date().toISOString() } : { doneBy: null, doneAt: null };
}

export const jobRoutes = new Hono<AppEnv>()
  .get("/:tripId/jobs", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const access = await tripAccess(db, tripId, c.get("email"), "follower", "jobs:view");
    const [rows, tags] = await Promise.all([db.select().from(jobs).where(eq(jobs.tripId, tripId)).all(), tagsFor(db, tripId, "job")]);
    return c.json(
      rows
        .map((j) => ({ ...j, partIds: tags.get(j.id) ?? [] }))
        .filter((j) => canSeeJob(access, j.partIds))
        .sort(compareJobs),
    );
  })

  .post("/:tripId/jobs", async (c) => {
    const db = getDb(c.env);
    const tripId = c.req.param("tripId");
    const email = c.get("email");
    const access = await tripAccess(db, tripId, email, "participant");
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseJob(body, false);
    const partIds = parsePartIds(body.partIds, access.allParts.map((p) => p.id));
    checkTagsInScope(partIds, access.scope);
    await checkAssignee(db, tripId, input.assigneeEmail);
    const job = await db
      .insert(jobs)
      .values({ id: crypto.randomUUID(), tripId, ...input, title: input.title!, ...doneFields(input, null, email), createdBy: email })
      .returning()
      .get();
    if (partIds.length) await setTags(db, tripId, "job", job.id, partIds);
    return c.json({ ...job, partIds }, 201);
  })

  .patch("/:tripId/jobs/:jobId", async (c) => {
    const db = getDb(c.env);
    const { tripId, jobId } = c.req.param();
    const email = c.get("email");
    const loaded = await loadJob(db, tripId, jobId, email);
    const body = await c.req.json<Record<string, unknown>>();
    const input = parseJob(body, true);
    if ("assigneeEmail" in input) await checkAssignee(db, tripId, input.assigneeEmail);
    let partIds = loaded.partIds;
    if ("partIds" in body) {
      const requested = parsePartIds(body.partIds, loaded.access.allParts.map((p) => p.id));
      checkTagsInScope(requested, loaded.access.scope);
      partIds = mergeTags(loaded.partIds, requested, loaded.access.scope);
      await setTags(db, tripId, "job", jobId, partIds);
    }
    const job = Object.keys(input).length
      ? await db
          .update(jobs)
          .set({ ...input, ...doneFields(input, loaded.job, email), updatedAt: new Date().toISOString() })
          .where(eq(jobs.id, jobId))
          .returning()
          .get()
      : loaded.job;
    return c.json({ ...job, partIds });
  })

  .delete("/:tripId/jobs/:jobId", async (c) => {
    const db = getDb(c.env);
    const { tripId, jobId } = c.req.param();
    await loadJob(db, tripId, jobId, c.get("email"));
    await clearTags(db, tripId, "job", jobId);
    await db.delete(jobs).where(eq(jobs.id, jobId));
    return c.json({ ok: true });
  });

