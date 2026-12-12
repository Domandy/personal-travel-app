import { createRemoteJWKSet, jwtVerify } from "jose";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import type { AppEnv, Env } from "./env";

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function jwks(teamDomain: string) {
  let set = jwksCache.get(teamDomain);
  if (!set) {
    set = createRemoteJWKSet(new URL(`https://${teamDomain}/cdn-cgi/access/certs`));
    jwksCache.set(teamDomain, set);
  }
  return set;
}

export const normaliseEmail = (email: string) => email.trim().toLowerCase();

/** Works out who is calling. Cloudflare Access signs every request in UAT and production. */
export async function identify(req: Request, env: Env): Promise<string | null> {
  if (env.APP_ENV === "development") {
    const override = req.headers.get("x-dev-user");
    const email = override || env.DEV_USER_EMAIL;
    return email ? normaliseEmail(email) : null;
  }
  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  try {
    const { payload } = await jwtVerify(token, jwks(env.ACCESS_TEAM_DOMAIN), {
      issuer: `https://${env.ACCESS_TEAM_DOMAIN}`,
      audience: env.ACCESS_AUD,
    });
    return typeof payload.email === "string" ? normaliseEmail(payload.email) : null;
  } catch {
    return null;
  }
}

export const requireUser = createMiddleware<AppEnv>(async (c, next) => {
  const email = await identify(c.req.raw, c.env);
  if (!email) throw new HTTPException(401, { message: "Not signed in" });
  c.set("email", email);
  await next();
});

export function ownerEmails(env: Env): Set<string> {
  return new Set(
    (env.OWNER_EMAILS ?? "")
      .split(",")
      .map(normaliseEmail)
      .filter(Boolean),
  );
}
