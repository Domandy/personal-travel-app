# Holiyays

A personal travel planner: trips, itineraries, packing lists, and the people coming along.

- **Owners** (you and your partner) create trips and invite people.
- **Participants** can edit a trip and get their own packing list.
- **Followers** see the itinerary overview only (no costs, bookings, documents, notes, jobs, packing or people). Owners can also let them see memories.

Feature backlog lives in [GitHub issues](https://github.com/Domandy/personal-travel-app/issues).

## Stack

| Part | Choice |
| --- | --- |
| App | React 19, TypeScript, Vite, React Router, TanStack Query |
| Styling | Tailwind CSS v4 with a small retro design system in `src/styles.css` |
| API | Hono on a Cloudflare Worker (same Worker serves the app) |
| Database | Cloudflare D1 with Drizzle ORM and SQL migrations |
| Photos and documents | Cloudflare R2 (`personal-travel-app-media-uat` / `personal-travel-app-media`), served through the Worker so trip access rules apply |
| Sign-in | Cloudflare Access with email one-time codes; the app decides access per trip |
| Hosting | Cloudflare Workers, `uat` and `production` environments |

## Local development

```sh
npm install
cp .dev.vars.example .dev.vars   # pick who you're signed in as locally
npm run db:migrate:local
npm run dev
```

Locally there is no Cloudflare Access. You're signed in as `DEV_USER_EMAIL`, and API calls can send an
`x-dev-user` header to act as someone else.

## Database changes

Edit `db/schema.ts`, then `npm run db:generate -- --name <what-changed>` to write a migration into `migrations/`.
Deploys apply pending migrations before the new code goes live.

## Deploying

- Merging to `main` deploys to **UAT** at https://uat.holiyays.app.
- Run the **Deploy** workflow manually with `production` to deploy to production at https://holiyays.app.

Both hostnames are Worker custom domains on the `holiyays.app` zone (set in the dashboard under Workers > Domains,
not in `wrangler.jsonc`, so the deploy token needs no zone permissions). `APP_HOST` in `wrangler.jsonc` is the canonical
hostname: `www.holiyays.app` and the old `*.workers.dev` URLs redirect there. Each Cloudflare Access app lists every
hostname of its Worker, so sign-in works before the redirect.

The workflow needs a `CLOUDFLARE_API_TOKEN` repository secret with Workers Scripts and D1 edit permissions.
Each Worker also needs an `OWNER_EMAILS` secret (comma-separated emails allowed to create trips) and, for place search
and automatic distances, a `GOOGLE_MAPS_API_KEY` (Google Cloud key with Places API (New), Routes API and Map Tiles API enabled).
`ORS_API_KEY` from [OpenRouteService](https://openrouteservice.org/dev/#/signup) is a free fallback used only when no Google key
is set; it misses many Australian street addresses. Store these as GitHub repository secrets and the Deploy workflow copies them onto the Worker.

### Invite emails

Adding someone to a trip emails them an invite (trip name, who invited them, their role, and a link). It sends through
[Resend](https://resend.com) from `invites@holiyays.app`: verify that domain in Resend and add a `RESEND_API_KEY` repository
secret. A `send_email` binding named `EMAIL` (Cloudflare Email Service) is used instead when present. `EMAIL_FROM` overrides
the sender. With neither set, invites still work and the People page offers a link to copy. The template is
`shared/inviteEmail.ts`; it uses no images because the app sits behind Cloudflare Access.
