import { ROLE_LABELS, type Role } from "./types";
import { tripColor } from "./palette";
import { parseDay } from "../src/lib/dates";

export interface InviteEmailInput {
  tripName: string;
  destination: string | null;
  startDate: string | null;
  endDate: string | null;
  color: string;
  role: Role;
  /** Name of whoever sent the invite, or their email if they haven't set one. */
  inviter: string;
  /** Who the invite is for, so they know which address to sign in with. */
  to: string;
  /** Link straight to the trip. */
  url: string;
}

export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

/** What each role can do, phrased for someone being invited. */
const ROLE_PITCH: Record<Role, string> = {
  owner: "You can plan everything and invite other people.",
  participant: "You can add plans, edit the itinerary and keep your own packing list.",
  follower: "You can follow along with the itinerary as plans come together.",
};

const dayFmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-AU", { timeZone: "UTC", ...opts });

/** "3 – 17 Jan 2027", "28 Dec 2026 – 4 Jan 2027", or null when there are no dates. */
export function inviteDates(start: string | null, end: string | null): string | null {
  if (!start && !end) return null;
  const full = dayFmt({ day: "numeric", month: "short", year: "numeric" });
  if (!start || !end || start === end) return full.format(parseDay((start ?? end)!));
  const s = parseDay(start);
  const e = parseDay(end);
  const left =
    s.getUTCFullYear() !== e.getUTCFullYear()
      ? full.format(s)
      : s.getUTCMonth() !== e.getUTCMonth()
        ? dayFmt({ day: "numeric", month: "short" }).format(s)
        : dayFmt({ day: "numeric" }).format(s);
  return `${left} – ${full.format(e)}`;
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

/**
 * The invite email. Table layout and inline styles so it renders in Gmail,
 * Outlook and Apple Mail. No images: the app sits behind Cloudflare Access, so
 * mail clients can't load anything from it.
 */
export function inviteEmail(input: InviteEmailInput): EmailContent {
  const c = tripColor(input.color);
  const when = inviteDates(input.startDate, input.endDate);
  const where = input.destination?.trim() || null;
  const role = ROLE_LABELS[input.role].toLowerCase();
  const article = input.role === "owner" ? "an" : "a";
  const subject = `${input.inviter} invited you to ${input.tripName}`;
  const details = [where, when].filter(Boolean) as string[];

  const text = [
    `${input.inviter} has invited you to "${input.tripName}" on Holiyays as ${article} ${role}.`,
    ...(details.length ? ["", details.join(" · ")] : []),
    "",
    ROLE_PITCH[input.role],
    "",
    `Open the trip: ${input.url}`,
    "",
    `Sign in with ${input.to}. We'll email you a one-time code, no password needed.`,
    "",
    "Holiyays · trip plans, packing and the people coming along",
  ].join("\n");

  const e = escapeHtml;
  const ink = "#3F414E";
  const muted = "#6A6C7A";
  const font = "Figtree, 'Segoe UI', Helvetica, Arial, sans-serif";
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#F7F5F0;">
<div style="display:none;max-height:0;overflow:hidden;">${e(`You're ${article} ${role} on ${input.tripName}. Open it to see the plans.`)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F5F0;">
<tr><td align="center" style="padding:32px 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 4px 16px;font-family:${font};font-size:22px;font-weight:800;color:${ink};">
      <span style="color:#FF9F5A;">&#9728;</span> Holiyays
    </td></tr>
    <tr><td style="background:#FFFFFF;border:1px solid #E6E6EB;border-radius:20px;overflow:hidden;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:${c.sky};padding:28px 28px 0;border-radius:20px 20px 0 0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="font-family:${font};font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:${ink};">You're invited</td>
            <td align="right"><span style="display:inline-block;width:44px;height:44px;border-radius:22px;background:${c.sun};"></span></td>
          </tr></table>
        </td></tr>
        <tr><td style="background:${c.sky};line-height:0;font-size:0;">
          <div style="height:28px;background:${c.far};border-radius:60% 60% 0 0 / 100% 100% 0 0;margin:0 -10%;"></div>
        </td></tr>
        <tr><td style="background:${c.band};padding:18px 28px;font-family:${font};color:${c.ink};">
          <div style="font-size:26px;line-height:1.2;font-weight:800;">${e(input.tripName)}</div>
          ${details.length ? `<div style="font-size:15px;line-height:1.5;margin-top:4px;">${e(details.join(" · "))}</div>` : ""}
        </td></tr>
        <tr><td style="padding:24px 28px 8px;font-family:${font};font-size:16px;line-height:1.55;color:${ink};">
          <p style="margin:0 0 12px;"><strong>${e(input.inviter)}</strong> has added you to this trip as ${article}
            <span style="display:inline-block;padding:2px 10px;border-radius:999px;background:#DDEFD9;color:#2F6B4F;font-size:13px;font-weight:700;">${e(ROLE_LABELS[input.role])}</span></p>
          <p style="margin:0 0 20px;">${e(ROLE_PITCH[input.role])}</p>
        </td></tr>
        <tr><td style="padding:0 28px 24px;">
          <a href="${e(input.url)}" style="display:inline-block;background:${ink};color:#FFFFFF;font-family:${font};font-size:16px;font-weight:700;text-decoration:none;padding:14px 26px;border-radius:999px;">Open the trip</a>
        </td></tr>
        <tr><td style="padding:16px 28px 24px;border-top:1px dashed #ECECF0;font-family:${font};font-size:14px;line-height:1.5;color:${muted};">
          Sign in with <strong style="color:${ink};">${e(input.to)}</strong>. We'll email you a one-time code, so there's no password to remember.
        </td></tr>
      </table>
    </td></tr>
    <tr><td style="padding:16px 4px;font-family:${font};font-size:12px;line-height:1.5;color:${muted};">
      You're getting this because ${e(input.inviter)} added your email to a trip on Holiyays. Not expecting it? You can ignore it.
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
  return { subject, html, text };
}
