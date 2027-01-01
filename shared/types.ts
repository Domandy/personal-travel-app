import type { TravelDetails, TravelMode } from "./travel";
import type { PartScope, TripPart } from "./parts";
import type { PlanDocument } from "./documents";
import type { Permission } from "./permissions";

export type Role = "owner" | "participant" | "follower";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  participant: "Participant",
  follower: "Follower",
};

export const ROLE_HINTS: Record<Role, string> = {
  owner: "Full control, including inviting people",
  participant: "Can edit the trip and gets a personal packing list",
  follower: "Can see the itinerary overview only",
};

export interface Me {
  email: string;
  name: string | null;
  canCreateTrips: boolean;
  /** True when the app can email invites itself. */
  emailInvites?: boolean;
}

/** How an invite email went: sent, no email provider set up ("off"), or failed. Null when no email was due. */
export type InviteEmailStatus = "sent" | "off" | "failed" | null;

export interface Trip {
  id: string;
  name: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  timeZone: string | null;
  color: string;
  /** Scene override; null means auto-pick from the destination. */
  scene: string | null;
  notes: string | null;
  archived: boolean;
  /** Owners can let followers see memories as well as the itinerary. */
  followersSeeMemories: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripWithRole extends Trip {
  role: Role;
}

/** One trip as its page loads it. People on only some parts get those parts' dates. */
export interface TripDetail extends TripWithRole {
  /** The parts this person can see, in date order. */
  parts: TripPart[];
  /** null = on the whole trip; otherwise the parts they were invited to. */
  partScope: PartScope;
  /** What this person may see and do (shared/permissions.ts). */
  permissions: Permission[];
}

export interface Member {
  email: string;
  name: string | null;
  role: Role;
  invitedBy: string | null;
  invitedAt: string;
  joinedAt: string | null;
  /** Parts they're on; empty means the whole trip. */
  partIds: string[];
}

export type TripInput = Pick<Trip, "name" | "destination" | "startDate" | "endDate" | "timeZone" | "color" | "scene" | "notes">;

export const canEdit = (role: Role) => role === "owner" || role === "participant";
export const canManage = (role: Role) => role === "owner";

export type ItineraryType = "travel" | "activity" | "food" | "stay" | "note";

export const ITINERARY_TYPE_META: Record<ItineraryType, { label: string; code: string }> = {
  travel: { label: "Travel", code: "Travel" },
  activity: { label: "Activity", code: "Activity" },
  food: { label: "Food & drink", code: "Food" },
  stay: { label: "Stay", code: "Stay" },
  note: { label: "Note", code: "Note" },
};

export interface ItineraryItem {
  id: string;
  tripId: string;
  type: ItineraryType;
  title: string;
  day: string;
  startTime: string | null;
  endDay: string | null;
  endTime: string | null;
  location: string | null;
  mode: TravelMode | null;
  fromPlace: string | null;
  toPlace: string | null;
  fromLat: number | null;
  fromLng: number | null;
  toLat: number | null;
  toLng: number | null;
  details: TravelDetails | null;
  url: string | null;
  confirmation: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Present when details.vehicleId points at a known vehicle. */
  vehicle?: VehicleSummary | null;
  expenses: Expense[];
  /** Booking PDFs, tickets and the like, oldest first. */
  documents: PlanDocument[];
  /** Called off but kept on the plan, crossed out. */
  cancelled: boolean;
  /** Parts this plan is tagged with. Empty means it goes by its dates. */
  partIds: string[];
}

export type ExpenseCategory = "booking" | "fuel" | "charging" | "tolls" | "parking" | "food" | "other";

export const EXPENSE_CATEGORIES: Record<ExpenseCategory, string> = {
  booking: "Booking / ticket",
  fuel: "Fuel",
  charging: "Charging",
  tolls: "Tolls",
  parking: "Parking",
  food: "Food",
  other: "Other",
};

export interface Expense {
  id: string;
  /** null = an extra cost that isn't tied to a plan. */
  itemId: string | null;
  category: ExpenseCategory;
  label: string | null;
  amountMinor: number;
  currency: string;
  paid: boolean;
  position: number;
}

/** A cost as the Costs screen lists it. */
export interface Cost extends Expense {
  tripId: string;
  /** YYYY-MM-DD it was spent or is due. */
  incurredOn: string | null;
  /** Trip parts it is tagged with (extras only). Empty means the whole trip. */
  partIds: string[];
  /** The plan it belongs to, if any. */
  item: { id: string; title: string; day: string; cancelled: boolean } | null;
}

/**
 * A cost is "extra" when it isn't part of the plan as it stands: it has no
 * plan, or its plan was cancelled. Everything else is "on the plan".
 */
export const isExtraCost = (c: Pick<Cost, "item">) => !c.item || c.item.cancelled;

/** What the client sends: amounts as decimals. */
export interface ExpenseInput {
  category: ExpenseCategory;
  label?: string | null;
  amount: number | string;
  currency: string;
  paid: boolean;
}

export type ItineraryInput = Pick<
  ItineraryItem,
  | "type"
  | "cancelled"
  | "title"
  | "day"
  | "startTime"
  | "endDay"
  | "endTime"
  | "location"
  | "mode"
  | "fromPlace"
  | "toPlace"
  | "fromLat"
  | "fromLng"
  | "toLat"
  | "toLng"
  | "details"
  | "url"
  | "confirmation"
  | "notes"
>;

export type VehicleKind = "car" | "campervan" | "motorbike" | "bike" | "other";

export const VEHICLE_KINDS: Record<VehicleKind, string> = {
  car: "Car",
  campervan: "Campervan",
  motorbike: "Motorbike",
  bike: "Bike",
  other: "Other",
};

export interface VehicleSummary {
  id: string;
  name: string;
  kind: VehicleKind;
  powertrain: string | null;
  ownerEmail: string;
}

export interface Vehicle extends VehicleSummary {
  notes: string | null;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleUse {
  itemId: string;
  tripId: string;
  tripName: string;
  day: string;
  title: string;
  mode: TravelMode | null;
  distanceKm: number | null;
}

/** Sort order within a day: timed items by time, then untimed items in the order they were added. */
export function compareItems(a: ItineraryItem, b: ItineraryItem): number {
  if (a.day !== b.day) return a.day < b.day ? -1 : 1;
  if (a.startTime && b.startTime && a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
  if (a.startTime && !b.startTime) return 1;
  if (!a.startTime && b.startTime) return -1;
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

/** A packing category someone made up, e.g. "Beach" or "Car". Each list has its own. */
export interface PackingCategory {
  id: string;
  name: string;
  position: number;
}

/** Category names match ignoring case and extra spaces, so "beach " and "Beach" are one category. */
export const categoryKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

export interface PackingItem {
  id: string;
  listId: string;
  name: string;
  /** null = no category. */
  categoryId: string | null;
  /** Order within its category. */
  position: number;
  quantity: number;
  packed: boolean;
  /** Flagged as still needing to be bought. */
  toBuy: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Parts it's needed for. Empty means the whole trip. */
  partIds: string[];
}

export interface PackingList {
  id: string;
  /** null for the trip's shared list. */
  ownerEmail: string | null;
  ownerName: string | null;
  canEdit: boolean;
  /** In the order people arranged them. */
  categories: PackingCategory[];
  items: PackingItem[];
}

/** Items in the order people arranged them: by position, then when they were added. */
export function comparePackingItems(a: Pick<PackingItem, "position" | "createdAt">, b: Pick<PackingItem, "position" | "createdAt">) {
  return a.position - b.position || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0);
}

/** Something to do for a trip, like booking accommodation or organising visas. */
export interface Job {
  id: string;
  tripId: string;
  title: string;
  notes: string | null;
  /** YYYY-MM-DD, optional. */
  dueDate: string | null;
  assigneeEmail: string | null;
  done: boolean;
  doneBy: string | null;
  doneAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Parts it's for. Empty means the whole trip. */
  partIds: string[];
}

export type JobInput = Pick<Job, "title" | "notes" | "dueDate" | "assigneeEmail" | "done" | "partIds">;

/** Open jobs first, then by due date (undated last), then oldest first. */
export function compareJobs(a: Pick<Job, "done" | "dueDate" | "createdAt">, b: Pick<Job, "done" | "dueDate" | "createdAt">): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

export interface PlaceResult {
  label: string;
  name: string;
  lat: number;
  lng: number;
  town?: string | null;
}

/** A search suggestion. Google suggestions carry an id and need a lookup for coordinates. */
export interface PlaceSuggestion {
  id?: string;
  label: string;
  name: string;
  lat?: number;
  lng?: number;
  town?: string | null;
}

export interface RouteResult {
  distanceKm: number;
  durationMin: number;
  /** Encoded polyline (precision 5), when asked for. */
  polyline?: string;
}

export interface ChargerResult {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  /** Fastest connector, kW. */
  maxKw: number | null;
  connectors: { type: string; count: number; maxKw: number | null }[];
}
