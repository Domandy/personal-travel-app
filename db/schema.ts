import { sqliteTable, text, integer, primaryKey, index } from "drizzle-orm/sqlite-core";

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
  notes: text("notes"),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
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
    /** For things that finish on a later day, like an overnight flight. */
    endDay: text("end_day"),
    endTime: text("end_time"),
    location: text("location"),
    url: text("url"),
    confirmation: text("confirmation"),
    notes: text("notes"),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("itinerary_trip_day_idx").on(t.tripId, t.day)],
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

export const packingItems = sqliteTable(
  "packing_items",
  {
    id: text("id").primaryKey(),
    listId: text("list_id")
      .notNull()
      .references(() => packingLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category").notNull().default("other"),
    quantity: integer("quantity").notNull().default(1),
    packed: integer("packed", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").notNull(),
    ...timestamps,
  },
  (t) => [index("packing_items_list_idx").on(t.listId)],
);
