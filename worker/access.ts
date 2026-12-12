import { and, eq } from "drizzle-orm";
import { HTTPException } from "hono/http-exception";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import * as schema from "../db/schema";
import type { Role } from "../shared/types";

type DB = DrizzleD1Database<typeof schema>;

const RANK: Record<Role, number> = { follower: 1, participant: 2, owner: 3 };

/** Returns the caller's role on a trip, or throws 404 if they are not on it. */
export async function roleOn(db: DB, tripId: string, email: string): Promise<Role> {
  const row = await db
    .select({ role: schema.tripMembers.role })
    .from(schema.tripMembers)
    .where(and(eq(schema.tripMembers.tripId, tripId), eq(schema.tripMembers.email, email)))
    .get();
  if (!row) throw new HTTPException(404, { message: "Trip not found" });
  return row.role;
}

export async function requireRole(db: DB, tripId: string, email: string, atLeast: Role): Promise<Role> {
  const role = await roleOn(db, tripId, email);
  if (RANK[role] < RANK[atLeast]) {
    throw new HTTPException(403, { message: "You don't have permission to do that on this trip" });
  }
  return role;
}
