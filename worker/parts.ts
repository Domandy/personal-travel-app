import { and, eq, inArray } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import { partTags, tripMembers, tripParts, trips } from "../db/schema";
import type { DB } from "./db";
import { sortParts, type PartScope, type PartSubject, type TripPart } from "../shared/parts";
import type { Role } from "../shared/types";
import { permissionsFor, type Permission } from "../shared/permissions";

const RANK: Record<Role, number> = { follower: 1, participant: 2, owner: 3 };

export interface TripAccess {
  role: Role;
  /** null = the whole trip; otherwise the part ids this person was invited to. */
  scope: PartScope;
  /** Every part on the trip, in date order. */
  allParts: TripPart[];
  /** The parts this person can see. */
  parts: TripPart[];
  /** What this person may see and do (shared/permissions.ts). */
  permissions: Permission[];
}

export async function loadParts(db: DB, tripId: string): Promise<TripPart[]> {
  const rows = await db
    .select({ id: tripParts.id, tripId: tripParts.tripId, name: tripParts.name, startDate: tripParts.startDate, endDate: tripParts.endDate, color: tripParts.color })
    .from(tripParts)
    .where(eq(tripParts.tripId, tripId))
    .all();
  return sortParts(rows);
}

/**
 * The caller's role and which parts they can see. Throws 404 when the trip
 * doesn't exist or they're not on it, and 403 when their role is too low or
 * they lack the `need` permission.
 * Owners always see the whole trip.
 */
export async function tripAccess(db: DB, tripId: string, email: string, atLeast: Role = "follower", need?: Permission): Promise<TripAccess> {
  const [member, tags, allParts, sharing] = await Promise.all([
    db
      .select({ role: tripMembers.role })
      .from(tripMembers)
      .where(and(eq(tripMembers.tripId, tripId), eq(tripMembers.email, email)))
      .get(),
    db
      .select({ partId: partTags.partId })
      .from(partTags)
      .where(and(eq(partTags.tripId, tripId), eq(partTags.subjectType, "member"), eq(partTags.subjectId, email)))
      .all(),
    loadParts(db, tripId),
    db.select({ followersSeeMemories: trips.followersSeeMemories }).from(trips).where(eq(trips.id, tripId)).get(),
  ]);
  if (!member || !sharing) throw new HTTPException(404, { message: "Trip not found" });
  if (RANK[member.role] < RANK[atLeast]) {
    throw new HTTPException(403, { message: "You don't have permission to do that on this trip" });
  }
  const permissions = permissionsFor(member.role, sharing);
  if (need && !permissions.includes(need)) {
    throw new HTTPException(403, { message: "You don't have permission to see that on this trip" });
  }
  const scope = member.role === "owner" || tags.length === 0 ? null : tags.map((t) => t.partId);
  return { role: member.role, scope, allParts, parts: scope ? allParts.filter((p) => scope.includes(p.id)) : allParts, permissions };
}

/** For changes only people on the whole trip may make (trip details, parts). */
export function requireWholeTrip(access: TripAccess) {
  if (access.scope) throw new HTTPException(403, { message: "Only people on the whole trip can do that" });
}

/** Part ids for each subject, e.g. every packing item on a trip. */
export async function tagsFor(db: DB, tripId: string, type: PartSubject, ids?: string[]): Promise<Map<string, string[]>> {
  if (ids && ids.length === 0) return new Map();
  const rows = await db
    .select({ subjectId: partTags.subjectId, partId: partTags.partId })
    .from(partTags)
    .where(
      and(
        eq(partTags.tripId, tripId),
        eq(partTags.subjectType, type),
        // D1 limits bound parameters, so only filter by id for small lists.
        ids && ids.length <= 50 ? inArray(partTags.subjectId, ids) : undefined,
      ),
    )
    .all();
  const out = new Map<string, string[]>();
  for (const r of rows) out.set(r.subjectId, [...(out.get(r.subjectId) ?? []), r.partId]);
  return out;
}

/** Statements that replace a subject's tags; run them in a batch. */
export function setTagsStatements(db: DB, tripId: string, type: PartSubject, subjectId: string, partIds: string[]) {
  const del = db.delete(partTags).where(and(eq(partTags.tripId, tripId), eq(partTags.subjectType, type), eq(partTags.subjectId, subjectId)));
  if (!partIds.length) return [del] as const;
  return [del, db.insert(partTags).values(partIds.map((partId) => ({ tripId, partId, subjectType: type, subjectId })))] as const;
}

export async function setTags(db: DB, tripId: string, type: PartSubject, subjectId: string, partIds: string[]) {
  const [first, ...rest] = setTagsStatements(db, tripId, type, subjectId, partIds);
  await db.batch([first, ...rest]);
}

export async function clearTags(db: DB, tripId: string, type: PartSubject, subjectId: string) {
  await db.delete(partTags).where(and(eq(partTags.tripId, tripId), eq(partTags.subjectType, type), eq(partTags.subjectId, subjectId)));
}

/** Checks that someone limited to some parts only tags things with those parts. */
export function checkTagsInScope(partIds: string[], scope: PartScope) {
  if (scope && partIds.some((id) => !scope.includes(id))) {
    throw new HTTPException(403, { message: "You can only use the parts you're on" });
  }
}
