export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** Photos, videos and plan documents (R2). Optional so the app still runs before a bucket exists. */
  MEDIA?: R2Bucket;
  APP_ENV: "development" | "uat" | "production";
  /** Canonical hostname, e.g. holiyays.app. Requests on any other host redirect here. Empty locally. */
  APP_HOST?: string;
  /** e.g. myteam.cloudflareaccess.com */
  ACCESS_TEAM_DOMAIN: string;
  /** Audience tag of the Cloudflare Access application. */
  ACCESS_AUD: string;
  /** Comma-separated emails allowed to create trips (secret). */
  OWNER_EMAILS?: string;
  /** OpenRouteService key for place search and routing (secret). */
  GOOGLE_MAPS_API_KEY?: string;
  ORS_API_KEY?: string;
  /** Cloudflare Email Service binding for invite emails. Optional; Resend is used when it's missing. */
  EMAIL?: SendEmail;
  /** Resend API key for invite emails (secret). Without a provider the app shows a copy-link box instead. */
  RESEND_API_KEY?: string;
  /** Sender, e.g. "Holiyays <invites@holiyays.app>". The domain must be verified with the provider. */
  EMAIL_FROM?: string;
  /** Local development only: who you are signed in as. */
  DEV_USER_EMAIL?: string;
}

export interface Vars {
  email: string;
}

export type AppEnv = { Bindings: Env; Variables: Vars };
