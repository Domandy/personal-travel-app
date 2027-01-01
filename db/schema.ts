import { sqliteTable, text, integer, real, primaryKey, index } from "drizzle-orm/sqlite-core";
import type { DocumentType } from "../shared/documents";

const timestamps = {
  createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  updatedAt: text("updated_at").notNull().$defaultFn(() => new Date().toISOString()),
};

/** Anyone who has signed in. Email is the identity (from Cloudflare Access). */
export const users = sqliteTable("users", {
  email: text("email").primaryKey(),
  name: text("name"),
  ...timestamps,
});

export const trips = sqliteTable("trips", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  destination: text("destination"),
  /** ISO dates, YYYY-MM-DD, in the trip's local time. */
  startDate: text("start_date"),
  endDate: text("end_date"),
  /** IANA time zone of the destination, e.g. Europe/Rome. */
  timeZone: text("time_zone"),
  /** One of the palette keys in shared/palette.ts. */
  color: text("color").notNull().default("sunset"),
  /** Landscape for the trip card (shared/scenes.ts). Null means pick one from the destination. */
  scene: text("scene"),
  notes: text("notes"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  /** Followers only see the itinerary overview; owners can also let them see memories. */
  followersSeeMemories: integer("followers_see_memories", { mode: "boolean" }).notNull().default(false),
  createdBy: text("created_by").notNull(),
  ...timestamps,
});

/**
 * Who can see a trip. Keyed by email so people can be invited before they
 * have ever signed in.
 */
export const tripMembers = sqliteTable(
  "trip_members",
  {
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role", { enum: ["owner", "participant", "follower"] }).notNull(),
    invitedBy: text("invited_by"),
    invitedAt: text("invited_at").notNull().$defaultFn(() => new Date().toISOString()),
    /** Set the first time the person opens the trip. */
    joinedAt: text("joined_at"),
  },
  (t) => [primaryKey({ columns: [t.tripId, t.email] }), index("trip_members_email_idx").on(t.email)],
);

/**
 * A part of a trip (e.g. "Christmas with family", then "Bike ride"). Parts can
 * overlap and needn't cover the whole trip.
 */
export const tripParts = sqliteTable(
  "trip_parts",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** YYYY-MM-DD, inclusive, in the trip's local time. */
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    /** A palette key in shared/palette.ts. */
    color: text("color").notNull().default("leaf"),
    ...timestamps,
  },
  (t) => [index("trip_parts_trip_idx").on(t.tripId)],
);

/**
 * Links anything on a trip to one or more parts. The rule everywhere: no tags
 * means the whole trip; tags mean only those parts. subjectType says what
 * subjectId points at (see PART_SUBJECTS in shared/parts.ts); members use their
 * email as the id.
 */
export const partTags = sqliteTable(
  "part_tags",
  {
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    partId: text("part_id")
      .notNull()
      .references(() => tripParts.id, { onDelete: "cascade" }),
    subjectType: text("subject_type").notNull(),
    subjectId: text("subject_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.partId, t.subjectType, t.subjectId] }),
    index("part_tags_subject_idx").on(t.tripId, t.subjectType, t.subjectId),
  ],
);

export const ITINERARY_TYPES = ["travel", "activity", "food", "stay", "note"] as const;

/** One thing happening on one day of a trip. Times are local to the trip. */
export const itineraryItems = sqliteTable(
  "itinerary_items",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    type: text("type", { enum: ITINERARY_TYPES }).notNull().default("activity"),
    title: text("title").notNull(),
    /** YYYY-MM-DD */
    day: text("day").notNull(),
    /** HH:MM, 24 hour. Null means "sometime that day". */
    startTime: text("start_time"),
    /** For things that finish on another day, like an overnight flight. Travel ends are local to the destination, so this can be the day before. */
    endDay: text("end_day"),
    endTime: text("end_time"),
    location: text("location"),
    /** Travel plans only. */
    mode: text("mode", { enum: ["plane", "train", "car", "bus", "ferry", "bike", "walk", "other"] }),
    fromPlace: text("from_place"),
    toPlace: text("to_place"),
    /** Coordinates when a place was picked from search. */
    fromLat: real("from_lat"),
    fromLng: real("from_lng"),
    toLat: real("to_lat"),
    toLng: real("to_lng"),
    /** JSON object of mode-specific details; see shared/travel.ts. */
    details: text("details", { mode: "json" }).$type<Record<string, string | number | boolean>>(),
    url: text("url"),
    confirmation: text("confirmation"),
    notes: text("notes"),
    /** Called off, but kept on the plan (crossed out) so its cost stays visible. */
    cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("itinerary_trip_day_idx").on(t.tripId, t.day)],
);

/**
 * A booking PDF, ticket or similar on a plan. Files live in R2 under
 * trips/<tripId>/documents/<id>. Deleting the plan deletes them.
 */
export const itineraryDocuments = sqliteTable(
  "itinerary_documents",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    itemId: text("item_id")
      .notNull()
      .references(() => itineraryItems.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** One of DOCUMENT_TYPES in shared/documents.ts, worked out from the file itself. */
    contentType: text("content_type").$type<DocumentType>().notNull(),
    bytes: integer("bytes").notNull(),
    createdBy: text("created_by").notNull(),
    createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  },
  (t) => [index("itinerary_documents_trip_idx").on(t.tripId), index("itinerary_documents_item_idx").on(t.itemId)],
);

/**
 * A packing list. ownerEmail null means the trip's shared list; otherwise it
 * is that person's personal list.
 */
export const packingLists = sqliteTable(
  "packing_lists",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    ownerEmail: text("owner_email"),
    ...timestamps,
  },
  (t) => [index("packing_lists_trip_idx").on(t.tripId)],
);

/** Categories people make up as they add things, e.g. "Beach" or "Car". One set per list. */
export const packingCategories = sqliteTable(
  "packing_categories",
  {
    id: text("id").primaryKey(),
    listId: text("list_id")
      .notNull()
      .references(() => packingLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("packing_categories_list_idx").on(t.listId)],
);

export const packingItems = sqliteTable(
  "packing_items",
  {
    id: text("id").primaryKey(),
    listId: text("list_id")
      .notNull()
      .references(() => packingLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** null = no category. */
    categoryId: text("category_id").references(() => packingCategories.id, { onDelete: "set null" }),
    /** Order within its category; ties fall back to when it was added. */
    position: integer("position").notNull().default(0),
    quantity: integer("quantity").notNull().default(1),
    packed: integer("packed", { mode: "boolean" }).notNull().default(false),
    /** Still needs buying before the trip. */
    toBuy: integer("to_buy", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("packing_items_list_idx").on(t.listId)],
);

/**
 * Jobs to do before or during a trip, like "book accommodation" or "organise
 * visas". One list per trip; owners and participants can change it.
 */
export const jobs = sqliteTable(
  "jobs",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    notes: text("notes"),
    /** YYYY-MM-DD in the trip's local time. */
    dueDate: text("due_date"),
    /** Who's doing it. Any owner or participant on the trip. */
    assigneeEmail: text("assignee_email"),
    done: integer("done", { mode: "boolean" }).notNull().default(false),
    doneBy: text("done_by"),
    doneAt: text("done_at"),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("jobs_trip_idx").on(t.tripId)],
);

/** Someone's own vehicles, reusable across trips. */
export const vehicles = sqliteTable(
  "vehicles",
  {
    id: text("id").primaryKey(),
    ownerEmail: text("owner_email").notNull(),
    name: text("name").notNull(),
    kind: text("kind", { enum: ["car", "campervan", "motorbike", "bike", "other"] }).notNull().default("car"),
    powertrain: text("powertrain"),
    notes: text("notes"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    ...timestamps,
  },
  (t) => [index("vehicles_owner_idx").on(t.ownerEmail)],
);

export const EXPENSE_CATEGORIES = ["booking", "fuel", "charging", "tolls", "parking", "food", "other"] as const;

/**
 * A trip's costs. Most belong to a plan (a drive can have several fuel or
 * charging stops); the rest are "extras" with no plan, like a non-refundable
 * deposit for a stop that was dropped. Deleting a plan never silently deletes
 * its costs: they become extras unless the caller asks to delete them too.
 */
export const itemExpenses = sqliteTable(
  "item_expenses",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    /** null = an extra cost that isn't tied to a plan. */
    itemId: text("item_id").references(() => itineraryItems.id, { onDelete: "set null" }),
    /** YYYY-MM-DD the money was spent or is due. Optional. */
    incurredOn: text("incurred_on"),
    createdBy: text("created_by"),
    category: text("category", { enum: EXPENSE_CATEGORIES }).notNull().default("booking"),
    label: text("label"),
    /** In the currency's minor unit (cents). */
    amountMinor: integer("amount_minor").notNull(),
    currency: text("currency").notNull(),
    paid: integer("paid", { mode: "boolean" }).notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  },
  (t) => [index("item_expenses_item_idx").on(t.itemId), index("item_expenses_trip_idx").on(t.tripId)],
);

export const MEMORY_KINDS = ["photo", "video", "note"] as const;

/**
 * A photo, video or written note from a day of the trip, optionally attached
 * to a plan. Files live in R2 under trips/<tripId>/<memoryId>/(full|thumb).
 */
export const memories = sqliteTable(
  "memories",
  {
    id: text("id").primaryKey(),
    tripId: text("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: MEMORY_KINDS }).notNull(),
    /** YYYY-MM-DD in the trip's local time. */
    day: text("day").notNull(),
    /** HH:MM local time it was taken or written, when known. Orders a day's memories. */
    takenTime: text("taken_time"),
    /** The plan it belongs to. Deleting the plan keeps the memory on its day. */
    itemId: text("item_id").references(() => itineraryItems.id, { onDelete: "set null" }),
    /** Caption for photos and videos; the text itself for notes. */
    text: text("text"),
    contentType: text("content_type"),
    bytes: integer("bytes"),
    width: integer("width"),
    height: integer("height"),
    /** Videos only. */
    durationSec: real("duration_sec"),
    hasThumb: integer("has_thumb", { mode: "boolean" }).notNull().default(false),
    /** False until the file has finished uploading. Notes are ready straight away. */
    ready: integer("ready", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("memories_trip_day_idx").on(t.tripId, t.day), index("memories_item_idx").on(t.itemId)],
);
