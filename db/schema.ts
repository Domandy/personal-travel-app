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
