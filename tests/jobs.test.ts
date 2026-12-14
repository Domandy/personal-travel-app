import { describe, expect, it } from "vitest";
import { compareJobs } from "../shared/types";
import { parseJob } from "../worker/validate";

const job = (done: boolean, dueDate: string | null, createdAt: string) => ({ done, dueDate, createdAt });

describe("jobs", () => {
  it("validates a new job", () => {
    expect(parseJob({ title: "  Organise visas ", dueDate: "2026-12-20", assigneeEmail: "Dom@Example.com" }, false)).toEqual({
      title: "Organise visas",
      dueDate: "2026-12-20",
      assigneeEmail: "dom@example.com",
    });
    expect(() => parseJob({ title: " " }, false)).toThrow();
    expect(() => parseJob({ title: "x", dueDate: "20/12/2026" }, false)).toThrow();
    expect(() => parseJob({ title: "x", assigneeEmail: "nope" }, false)).toThrow();
  });

  it("only touches given fields on update and clears with null", () => {
    expect(parseJob({ done: true }, true)).toEqual({ done: true });
    expect(parseJob({ dueDate: null, assigneeEmail: "" }, true)).toEqual({ dueDate: null, assigneeEmail: null });
  });

  it("orders open jobs by due date, undated last, done at the end", () => {
    const list = [
      job(true, "2026-01-01", "a"),
      job(false, null, "b"),
      job(false, "2026-12-20", "c"),
      job(false, "2026-12-01", "d"),
      job(false, null, "a"),
    ];
    expect(list.sort(compareJobs).map((j) => j.createdAt)).toEqual(["d", "c", "a", "b", "a"]);
  });
});
