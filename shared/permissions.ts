import type { Role } from "./types";

/**
 * What each role may see and do on a trip. Access is deny-by-default: a role
 * only gets what is listed here, so anything new stays hidden until it's added.
 */
export type Permission =
  /** The itinerary overview: what, when and where. */
  | "itinerary:view"
  /** Plan details: travel details, confirmations, links, documents, notes, vehicles; and the trip's notes. */
  | "itinerary:details"
  /** Costs and whether they're paid. */
  | "costs:view"
  | "itinerary:edit"
  | "jobs:view"
  | "jobs:edit"
  | "packing:view"
  | "packing:edit"
  | "memories:view"
  | "memories:edit"
  /** Who else is on the trip. */
  | "people:view"
  /** Invite, remove and change people. */
  | "people:manage"
  /** Trip name, dates, scene and notes. */
  | "trip:edit"
  /** Parts, sharing settings, archive and delete. */
  | "trip:manage";

const PARTICIPANT: readonly Permission[] = [
  "itinerary:view",
  "itinerary:details",
  "costs:view",
  "itinerary:edit",
  "jobs:view",
  "jobs:edit",
  "packing:view",
  "packing:edit",
  "memories:view",
  "memories:edit",
  "people:view",
  "trip:edit",
];

const GRANTS: Record<Role, readonly Permission[]> = {
  owner: [...PARTICIPANT, "people:manage", "trip:manage"],
  participant: PARTICIPANT,
  follower: ["itinerary:view"],
};

/** Per-trip switches owners use to give followers more. */
export interface FollowerSharing {
  followersSeeMemories: boolean;
}

export function permissionsFor(role: Role, sharing: FollowerSharing): Permission[] {
  const out = [...GRANTS[role]];
  if (role === "follower" && sharing.followersSeeMemories) out.push("memories:view");
  return out;
}

export const can = (who: { permissions: readonly Permission[] }, p: Permission) => who.permissions.includes(p);

/** Strips what the viewer may not see from a plan. Followers get the overview only: what, when and where. */
export function redactPlan<T extends { expenses: unknown[]; documents: unknown[] }>(plan: T, permissions: readonly Permission[]): T {
  let out = plan;
  if (!permissions.includes("itinerary:details")) {
    out = { ...out, details: null, url: null, confirmation: null, notes: null, documents: [], vehicle: null, createdBy: "" };
  }
  if (!permissions.includes("costs:view")) out = { ...out, expenses: [] };
  return out;
}
