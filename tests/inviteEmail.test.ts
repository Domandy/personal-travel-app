import { describe, expect, it, vi } from "vitest";
import { inviteDates, inviteEmail } from "../shared/inviteEmail";
import { sendEmail } from "../worker/email";
import type { Env } from "../worker/env";

const base = {
  tripName: "Tassie <road> trip",
  destination: "Hobart",
  startDate: "2027-01-03",
  endDate: "2027-01-17",
  color: "leaf",
  role: "participant" as const,
  inviter: "Dom",
  to: "friend@example.com",
  url: "https://example.com/trips/abc",
};

describe("invite email", () => {
  it("formats trip dates compactly", () => {
    expect(inviteDates("2027-01-03", "2027-01-17")).toBe("3 – 17 Jan 2027");
    expect(inviteDates("2027-01-28", "2027-02-04")).toBe("28 Jan – 4 Feb 2027");
    expect(inviteDates("2026-12-28", "2027-01-04")).toBe("28 Dec 2026 – 4 Jan 2027");
    expect(inviteDates(null, null)).toBeNull();
  });

  it("names the trip, the inviter and the role, and escapes HTML", () => {
    const mail = inviteEmail(base);
    expect(mail.subject).toBe("Dom invited you to Tassie <road> trip");
    expect(mail.html).toContain("Tassie &lt;road&gt; trip");
    expect(mail.html).not.toContain("<road>");
    expect(mail.html).toContain("Participant");
    expect(mail.html).toContain('href="https://example.com/trips/abc"');
    expect(mail.text).toContain("as a participant");
    expect(mail.text).toContain("Sign in with friend@example.com");
    expect(inviteEmail({ ...base, role: "owner" }).text).toContain("as an owner");
  });
});

describe("sendEmail", () => {
  const msg = { subject: "Hi", html: "<p>Hi</p>", text: "Hi", to: "a@b.com", replyTo: "dom@x.com" };
  const env = (extra: Partial<Env>) => ({ APP_ENV: "uat", ...extra }) as Env;

  it("is off without a provider", async () => {
    expect(await sendEmail(env({}), msg)).toBe("off");
  });

  it("posts to Resend and reports failures without throwing", async () => {
    const ok = vi.fn(async () => new Response("{}", { status: 200 }));
    expect(await sendEmail(env({ RESEND_API_KEY: "k" }), msg, ok as unknown as typeof fetch)).toBe("sent");
    const [, init] = ok.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ to: ["a@b.com"], reply_to: "dom@x.com", from: "Holiyays <invites@holiyays.app>" });
    const bad = vi.fn(async () => new Response("nope", { status: 403 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendEmail(env({ RESEND_API_KEY: "k" }), msg, bad as unknown as typeof fetch)).toBe("failed");
  });

  it("prefers the Cloudflare binding and splits the sender name", async () => {
    const send = vi.fn(async () => ({ messageId: "1" }));
    const status = await sendEmail(env({ EMAIL: { send } as unknown as SendEmail, EMAIL_FROM: "Holiyays <hi@holiyays.app>" }), msg);
    expect(status).toBe("sent");
    expect(send.mock.calls[0]).toMatchObject([{ from: { name: "Holiyays", email: "hi@holiyays.app" }, to: "a@b.com" }]);
  });
});
