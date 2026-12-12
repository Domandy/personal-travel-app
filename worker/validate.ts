import { HTTPException } from "hono/http-exception";
import { isTripColor } from "../shared/palette";
import type { Role, TripInput } from "../shared/types";

const bad = (message: string) => new HTTPException(400, { message });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function optionalString(v: unknown, field: string, max = 200): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw bad(`${field} must be text`);
  const s = v.trim();
  if (s.length > max) throw bad(`${field} is too long`);
  return s || null;
}

function optionalDate(v: unknown, field: string): string | null {
  const s = optionalString(v, field, 10);
  if (s && (!DATE.test(s) || Number.isNaN(Date.parse(s)))) throw bad(`${field} must be a date (YYYY-MM-DD)`);
  return s;
}

function optionalTimeZone(v: unknown): string | null {
  const s = optionalString(v, "Time zone", 64);
  if (!s) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: s });
    return s;
  } catch {
    throw bad("Time zone is not recognised");
  }
}

/** Validates a full trip (create) or a partial one (update). */
export function parseTrip(body: unknown, partial: boolean): Partial<TripInput> {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: Partial<TripInput> = {};
  if (!partial || "name" in b) {
    const name = optionalString(b.name, "Name", 120);
    if (!name) throw bad("Give the trip a name");
    out.name = name;
  }
  if ("destination" in b) out.destination = optionalString(b.destination, "Destination", 200);
  if ("startDate" in b) out.startDate = optionalDate(b.startDate, "Start date");
  if ("endDate" in b) out.endDate = optionalDate(b.endDate, "End date");
  if ("timeZone" in b) out.timeZone = optionalTimeZone(b.timeZone);
  if ("notes" in b) out.notes = optionalString(b.notes, "Notes", 5000);
  if ("color" in b) {
    if (!isTripColor(b.color)) throw bad("Unknown colour");
    out.color = b.color;
  }
  return out;
}

export function checkDateOrder(start: string | null | undefined, end: string | null | undefined) {
  if (start && end && end < start) throw bad("The trip can't end before it starts");
}

export function parseEmail(v: unknown): string {
  if (typeof v !== "string" || !EMAIL.test(v.trim())) throw bad("Enter a valid email address");
  return v.trim().toLowerCase();
}

export function parseRole(v: unknown, allowOwner = true): Role {
  const roles: Role[] = allowOwner ? ["owner", "participant", "follower"] : ["participant", "follower"];
  if (typeof v !== "string" || !roles.includes(v as Role)) throw bad("Unknown role");
  return v as Role;
}
