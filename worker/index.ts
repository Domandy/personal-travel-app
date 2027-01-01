import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { eq } from "drizzle-orm";
import { users } from "../db/schema";
import { getDb } from "./db";
import { ownerEmails, requireUser } from "./auth";
import { emailEnabled } from "./email";
import { tripRoutes } from "./routes/trips";
import { memberRoutes } from "./routes/members";
import { costRoutes } from "./routes/costs";
import { itineraryRoutes } from "./routes/itinerary";
import { documentRoutes } from "./routes/documents";
import { packingRoutes } from "./routes/packing";
import { jobRoutes } from "./routes/jobs";
import { vehicleRoutes } from "./routes/vehicles";
import { mapRoutes } from "./routes/maps";
import { memoryRoutes } from "./routes/memories";
import { weatherRoutes } from "./routes/weather";
import { canonicalRedirect } from "./canonical";
import type { AppEnv } from "./env";

const api = new Hono<AppEnv>()
  .use("*", requireUser)
  .get("/me", async (c) => {
    const email = c.get("email");
    const db = getDb(c.env);
    await db.insert(users).values({ email }).onConflictDoNothing();
    const user = await db.select().from(users).where(eq(users.email, email)).get();
    return c.json({ email, name: user?.name ?? null, canCreateTrips: ownerEmails(c.env).has(email), emailInvites: emailEnabled(c.env) });
  })
  .patch("/me", async (c) => {
    const email = c.get("email");
    const { name } = await c.req.json<{ name?: unknown }>();
    if (typeof name !== "string" || name.trim().length > 80) throw new HTTPException(400, { message: "Enter a name" });
    const db = getDb(c.env);
    await db
      .insert(users)
      .values({ email, name: name.trim() || null })
      .onConflictDoUpdate({ target: users.email, set: { name: name.trim() || null, updatedAt: new Date().toISOString() } });
    return c.json({ email, name: name.trim() || null, canCreateTrips: ownerEmails(c.env).has(email), emailInvites: emailEnabled(c.env) });
  })
  .route("/trips", tripRoutes)
  .route("/trips", memberRoutes)
  .route("/trips", itineraryRoutes)
  .route("/trips", documentRoutes)
  .route("/trips", packingRoutes)
  .route("/trips", jobRoutes)
  .route("/trips", costRoutes)
  .route("/trips", memoryRoutes)
  .route("/trips", weatherRoutes)
  .route("/vehicles", vehicleRoutes)
  .route("/maps", mapRoutes);

const app = new Hono<AppEnv>()
  .use("*", async (c, next) => canonicalRedirect(c.req.url, c.env.APP_HOST) ?? next())
  .route("/api", api)
  .onError((err, c) => {
    if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
    if (err instanceof SyntaxError) return c.json({ error: "Invalid JSON" }, 400);
    console.error(err);
    return c.json({ error: "Something went wrong" }, 500);
  });

app.notFound((c) => (c.req.path.startsWith("/api/") ? c.json({ error: "Not found" }, 404) : c.env.ASSETS.fetch(c.req.raw)));

export default app;
export type ApiType = typeof api;
