import { HTTPException } from "hono/http-exception";
import { isTripColor } from "../shared/palette";
import { isScene } from "../shared/scenes";
import { cleanDetails, cleanStayDetails, isTravelMode, type TravelMode } from "../shared/travel";
import { MAX_DOCUMENT_NAME } from "../shared/documents";
import { isCurrency, toMinor } from "../shared/money";
import type { ExpenseCategory } from "../shared/types";
import type { ItineraryInput, Role, TripInput } from "../shared/types";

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
  if ("scene" in b) {
    if (b.scene !== null && b.scene !== "" && !isScene(b.scene)) throw bad("Unknown scene");
    out.scene = b.scene ? (b.scene as string) : null;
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

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const ITINERARY_TYPES = ["travel", "activity", "food", "stay", "note"] as const;

function optionalTime(v: unknown, field: string): string | null {
  const s = optionalString(v, field, 5);
  if (s && !TIME.test(s)) throw bad(`${field} must be a time (HH:MM)`);
  return s;
}

function optionalUrl(v: unknown): string | null {
  const s = optionalString(v, "Link", 2000);
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    return u.toString();
  } catch {
    throw bad("Link must be a web address");
  }
}

export function parseItineraryItem(body: unknown, partial: boolean): Partial<ItineraryInput> {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: Partial<ItineraryInput> = {};
  if (!partial || "title" in b) {
    const title = optionalString(b.title, "Title", 200);
    if (!title) throw bad("Give it a title");
    out.title = title;
  }
  if (!partial || "day" in b) {
    const day = optionalDate(b.day, "Day");
    if (!day) throw bad("Pick a day");
    out.day = day;
  }
  if ("type" in b) {
    if (!ITINERARY_TYPES.includes(b.type as ItineraryInput["type"])) throw bad("Unknown type");
    out.type = b.type as ItineraryInput["type"];
  }
  if ("cancelled" in b) out.cancelled = !!b.cancelled;
  if ("startTime" in b) out.startTime = optionalTime(b.startTime, "Start time");
  if ("endTime" in b) out.endTime = optionalTime(b.endTime, "End time");
  if ("endDay" in b) out.endDay = optionalDate(b.endDay, "End day");
  if ("location" in b) out.location = optionalString(b.location, "Location", 300);
  if ("mode" in b) {
    if (b.mode != null && b.mode !== "" && !isTravelMode(b.mode)) throw bad("Unknown travel mode");
    out.mode = (b.mode || null) as TravelMode | null;
  }
  if ("fromPlace" in b) out.fromPlace = optionalString(b.fromPlace, "From", 200);
  if ("toPlace" in b) out.toPlace = optionalString(b.toPlace, "To", 200);
  for (const [key, lim] of [["fromLat", 90], ["toLat", 90], ["fromLng", 180], ["toLng", 180]] as const) {
    if (!(key in b)) continue;
    const v = b[key];
    if (v === null || v === "" || v === undefined) out[key] = null;
    else {
      const n = Number(v);
      if (!Number.isFinite(n) || Math.abs(n) > lim) throw bad("Invalid coordinates");
      out[key] = n;
    }
  }
  if ("url" in b) out.url = optionalUrl(b.url);
  if ("confirmation" in b) out.confirmation = optionalString(b.confirmation, "Booking reference", 100);
  if ("notes" in b) out.notes = optionalString(b.notes, "Notes", 5000);
  return out;
}

/**
 * End must not be before start once both are known. Travel is the exception: each
 * end is in its own local time, so a flight can land at an earlier time than it
 * took off, or even the day before across the date line (Auckland to Honolulu).
 */
export function checkItemOrder(i: { type: ItineraryInput["type"]; day: string; startTime: string | null; endDay: string | null; endTime: string | null }) {
  const endDay = i.endDay ?? i.day;
  if (i.type === "travel") {
    const dayBefore = new Date(Date.parse(`${i.day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    if (endDay < dayBefore) throw bad("It can't arrive more than a day before it leaves");
    return;
  }
  if (endDay < i.day) throw bad("It can't finish before it starts");
  if (endDay === i.day && i.startTime && i.endTime && i.endTime < i.startTime) {
    throw bad("End time is before the start time. For overnight plans, set an end day.");
  }
}

/** What a document is called, e.g. "Boarding pass". */
export function parseDocumentName(v: unknown): string {
  const name = optionalString(v, "Document name", MAX_DOCUMENT_NAME);
  if (!name) throw bad("Name the document");
  return name;
}

/** A category name: trimmed, single-spaced, 1 to 40 characters. */
export function parseCategoryName(v: unknown): string {
  const name = optionalString(v, "Category", 60)?.replace(/\s+/g, " ");
  if (!name) throw bad("Name the category");
  if (name.length > 40) throw bad("Category names can be up to 40 characters");
  return name;
}

/**
 * Validates a packing item (create) or a partial one (update). The category is
 * either an existing one (`categoryId`, null for none) or a new name
 * (`newCategory`), which the route finds or creates on the item's list.
 */
export function parsePackingItem(body: unknown, partial: boolean) {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: { name?: string; categoryId?: string | null; newCategory?: string; quantity?: number; packed?: boolean; toBuy?: boolean } = {};
  if (!partial || "name" in b) {
    const name = optionalString(b.name, "Item", 120);
    if (!name) throw bad("Name the item");
    out.name = name;
  }
  if (b.newCategory !== undefined && b.newCategory !== null && b.newCategory !== "") {
    out.newCategory = parseCategoryName(b.newCategory);
  } else if ("categoryId" in b) {
    if (b.categoryId !== null && typeof b.categoryId !== "string") throw bad("Unknown category");
    out.categoryId = (b.categoryId as string | null) || null;
  }
  if ("quantity" in b) {
    const q = Number(b.quantity);
    if (!Number.isInteger(q) || q < 1 || q > 99) throw bad("Quantity must be between 1 and 99");
    out.quantity = q;
  }
  if ("packed" in b) out.packed = !!b.packed;
  if ("toBuy" in b) out.toBuy = !!b.toBuy;
  return out;
}

/** A list of distinct ids, e.g. a new order for items or categories. */
export function parseIdList(raw: unknown, field: string, max = 500): string[] {
  if (!Array.isArray(raw) || raw.some((v) => typeof v !== "string")) throw bad(`${field} must be a list`);
  if (raw.length > max) throw bad(`${field} is too long`);
  const ids = [...new Set(raw as string[])];
  if (ids.length !== raw.length) throw bad(`${field} has repeats`);
  return ids;
}

/** Validates a job (create) or a partial one (update). Assignee and parts are checked by the route. */
export function parseJob(body: unknown, partial: boolean) {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: { title?: string; notes?: string | null; dueDate?: string | null; assigneeEmail?: string | null; done?: boolean } = {};
  if (!partial || "title" in b) {
    const title = optionalString(b.title, "Job", 160);
    if (!title) throw bad("Say what needs doing");
    out.title = title;
  }
  if ("notes" in b) out.notes = optionalString(b.notes, "Notes", 2000);
  if ("dueDate" in b) out.dueDate = optionalDate(b.dueDate, "Due date");
  if ("assigneeEmail" in b) {
    const e = optionalString(b.assigneeEmail, "Assignee", 254);
    if (e && !EMAIL.test(e)) throw bad("Assignee must be an email");
    out.assigneeEmail = e ? e.toLowerCase() : null;
  }
  if ("done" in b) out.done = !!b.done;
  return out;
}

/** Validates details against the mode. Travel plans carry a mode and details; stays carry accommodation details. */
export function resolveTravel(type: string, mode: TravelMode | null | undefined, details: unknown) {
  if (type === "stay") {
    try {
      const d = cleanStayDetails(details);
      return { mode: null, details: Object.keys(d).length ? d : null };
    } catch (e) {
      throw bad((e as Error).message);
    }
  }
  if (type !== "travel") return { mode: null, details: null };
  const m: TravelMode = mode ?? "other";
  try {
    return { mode: m, details: cleanDetails(m, details) };
  } catch (e) {
    throw bad((e as Error).message);
  }
}

const EXPENSE_CATEGORY_KEYS = ["booking", "fuel", "charging", "tolls", "parking", "food", "other"];

/** Validates the full list of costs for a plan. Empty amounts are skipped. */
export function parseExpenses(raw: unknown) {
  if (raw == null) return [];
  if (!Array.isArray(raw)) throw bad("Costs must be a list");
  if (raw.length > 50) throw bad("That's a lot of costs. Split the plan up?");
  const out: { category: ExpenseCategory; label: string | null; amountMinor: number; currency: string; paid: boolean }[] = [];
  for (const e of raw) {
    if (!e || typeof e !== "object") throw bad("Invalid cost");
    const x = e as Record<string, unknown>;
    if (x.amount === "" || x.amount == null) continue;
    const amount = Number(x.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10_000_000) throw bad("Costs must be positive amounts");
    if (!isCurrency(x.currency)) throw bad("Pick a currency for each cost");
    const category = EXPENSE_CATEGORY_KEYS.includes(x.category as string) ? (x.category as ExpenseCategory) : "other";
    out.push({ category, label: optionalString(x.label, "Cost label", 80), amountMinor: toMinor(amount, x.currency), currency: x.currency, paid: !!x.paid });
  }
  return out;
}

/** Validates one cost, as sent by the Costs screen. Amount and currency go together. */
export function parseCost(body: unknown, partial: boolean) {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: { category?: ExpenseCategory; label?: string | null; amountMinor?: number; currency?: string; paid?: boolean; incurredOn?: string | null } = {};
  if (!partial || "amount" in b || "currency" in b) {
    if (b.amount === "" || b.amount == null) throw bad("Enter an amount");
    const [e] = parseExpenses([b]);
    out.amountMinor = e.amountMinor;
    out.currency = e.currency;
  }
  if (!partial || "category" in b) out.category = EXPENSE_CATEGORY_KEYS.includes(b.category as string) ? (b.category as ExpenseCategory) : "other";
  if (!partial || "label" in b) out.label = optionalString(b.label, "Cost label", 80);
  if (!partial || "paid" in b) out.paid = !!b.paid;
  if ("incurredOn" in b) out.incurredOn = optionalDate(b.incurredOn, "Date");
  return out;
}

/** Validates a trip part (create) or a partial one (update). */
export function parsePart(body: unknown, partial: boolean) {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: { name?: string; startDate?: string; endDate?: string; color?: string } = {};
  if (!partial || "name" in b) {
    const name = optionalString(b.name, "Name", 80);
    if (!name) throw bad("Give the part a name");
    out.name = name;
  }
  for (const [key, label] of [["startDate", "Start date"], ["endDate", "End date"]] as const) {
    if (!partial || key in b) {
      const d = optionalDate(b[key], label);
      if (!d) throw bad(`Pick a ${label.toLowerCase()} for the part`);
      out[key] = d;
    }
  }
  if ("color" in b) {
    if (!isTripColor(b.color)) throw bad("Unknown colour");
    out.color = b.color;
  }
  return out;
}

export function checkPartDates(start: string, end: string) {
  if (end < start) throw bad("A part can't end before it starts");
}

/** A list of part ids that must all belong to the trip. */
export function parsePartIds(raw: unknown, tripPartIds: readonly string[]): string[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.some((v) => typeof v !== "string")) throw bad("Parts must be a list");
  const ids = [...new Set(raw as string[])];
  if (ids.some((id) => !tripPartIds.includes(id))) throw bad("Unknown trip part");
  return ids;
}

export interface MemoryInput {
  kind: "photo" | "video" | "note";
  day: string;
  takenTime: string | null;
  itemId: string | null;
  text: string | null;
  contentType: string | null;
  width: number | null;
  height: number | null;
  durationSec: number | null;
}

function optionalNumber(v: unknown, field: string, max: number): number | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0 || v > max) throw bad(`${field} is not valid`);
  return v;
}

/**
 * Validates a new memory, or changes to one (only day, time, plan and text can change).
 * File size is checked when the file arrives.
 */
export function parseMemory(body: unknown, partial: boolean, existingKind?: MemoryInput["kind"]): Partial<MemoryInput> {
  if (!body || typeof body !== "object") throw bad("Expected a JSON object");
  const b = body as Record<string, unknown>;
  const out: Partial<MemoryInput> = {};
  const kind = partial ? existingKind : b.kind;
  if (kind !== "photo" && kind !== "video" && kind !== "note") throw bad("Kind must be photo, video or note");
  if (!partial) {
    out.kind = kind;
    if (kind !== "note") {
      const type = optionalString(b.contentType, "File type", 100);
      const ok = kind === "photo" ? /^image\/[\w.+-]+$/ : /^video\/[\w.+-]+$/;
      if (!type || !ok.test(type)) throw bad(kind === "photo" ? "Photos must be images" : "Videos must be video files");
      out.contentType = type;
      out.width = optionalNumber(b.width, "Width", 100_000);
      out.height = optionalNumber(b.height, "Height", 100_000);
      out.durationSec = kind === "video" ? optionalNumber(b.durationSec, "Length", 24 * 3600) : null;
    }
  }
  if (!partial || "day" in b) {
    const day = optionalDate(b.day, "Day");
    if (!day) throw bad("Pick a day");
    out.day = day;
  }
  if ("takenTime" in b) {
    const t = optionalString(b.takenTime, "Time", 5);
    if (t && !TIME.test(t)) throw bad("Time must be HH:MM");
    out.takenTime = t;
  }
  if ("itemId" in b) out.itemId = optionalString(b.itemId, "Plan", 64);
  if (!partial || "text" in b) {
    out.text = optionalString(b.text, kind === "note" ? "Note" : "Caption", 5000);
    if (kind === "note" && !out.text) throw bad("Write something in the note");
  }
  return out;
}
