import { describe, expect, it } from "vitest";
import { canonicalRedirect } from "../worker/canonical";

describe("canonicalRedirect", () => {
  it("leaves the canonical host alone", () => {
    expect(canonicalRedirect("https://holiyays.app/trips/1", "holiyays.app")).toBeNull();
  });

  it("does nothing when no host is configured", () => {
    expect(canonicalRedirect("http://localhost:5173/", "")).toBeNull();
    expect(canonicalRedirect("http://localhost:5173/", undefined)).toBeNull();
  });

  it("redirects www and workers.dev, keeping path and query", () => {
    for (const from of ["https://www.holiyays.app", "https://personal-travel-app.dom-m-scott.workers.dev"]) {
      const res = canonicalRedirect(`${from}/trips/abc?day=2026-12-20`, "holiyays.app");
      expect(res?.status).toBe(301);
      expect(res?.headers.get("location")).toBe("https://holiyays.app/trips/abc?day=2026-12-20");
    }
  });
});
