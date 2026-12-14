import type { Env } from "./env";
import type { EmailContent } from "../shared/inviteEmail";

/** How a send went. "off" means no email provider is set up, so the app falls back to sharing the link. */
export type EmailStatus = "sent" | "off" | "failed";

const DEFAULT_FROM = "Holiyays <invites@holiyays.app>";

export function emailEnabled(env: Env): boolean {
  return Boolean(env.EMAIL || env.RESEND_API_KEY);
}

/**
 * Sends one email. Uses Cloudflare Email Service when the `EMAIL` binding exists,
 * otherwise Resend when `RESEND_API_KEY` is set. Never throws: invites still work
 * without email, so failures are logged and reported as a status.
 */
export async function sendEmail(
  env: Env,
  msg: EmailContent & { to: string; replyTo?: string },
  fetcher: typeof fetch = fetch,
): Promise<EmailStatus> {
  const from = env.EMAIL_FROM || DEFAULT_FROM;
  try {
    if (env.EMAIL) {
      const match = /^(.*)<(.+)>$/.exec(from.trim());
      await env.EMAIL.send({
        from: match ? { name: match[1].trim(), email: match[2].trim() } : from,
        to: msg.to,
        subject: msg.subject,
        html: msg.html,
        text: msg.text,
        ...(msg.replyTo ? { replyTo: msg.replyTo } : {}),
      });
      return "sent";
    }
    if (env.RESEND_API_KEY) {
      const res = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from,
          to: [msg.to],
          subject: msg.subject,
          html: msg.html,
          text: msg.text,
          ...(msg.replyTo ? { reply_to: msg.replyTo } : {}),
        }),
      });
      if (res.ok) return "sent";
      console.error("Resend refused the email", res.status, await res.text());
      return "failed";
    }
    return "off";
  } catch (err) {
    console.error("Email send failed", err);
    return "failed";
  }
}
