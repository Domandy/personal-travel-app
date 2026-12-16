import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  canEdit,
  compareJobs,
  type Job,
  type Member,
  type TripDetail,
} from "../../../shared/types";
import type { TripPart } from "../../../shared/parts";
import { api } from "../../lib/api";
import { useMe } from "../../lib/useMe";
import { daysBetween, formatDay, todayIso } from "../../lib/dates";
import {
  EmptyState,
  ErrorState,
  Field,
  FormError,
  Loading,
} from "../../components/ui";
import { CloseButton, Sheet } from "../../components/Sheet";
import {
  FilterChip,
  FilterGroup,
  FilterMenu,
} from "../../components/FilterMenu";
import { PartPicker, PartStamps, usePartView } from "./parts";

/** "anyone", "me", "none" (unassigned) or someone's email. */
type Who = string;

const personName = (
  m: Pick<Member, "email" | "name"> | undefined,
  email: string,
) => m?.name || email.split("@")[0];

export function Jobs() {
  const { trip, part, taggedInView } = usePartView();
  const me = useMe().data?.email ?? "";
  const qc = useQueryClient();
  const key = ["jobs", trip.id];
  const jobs = useQuery({ queryKey: key, queryFn: () => api.jobs(trip.id) });
  const members = useQuery({
    queryKey: ["members", trip.id],
    queryFn: () => api.members(trip.id),
  });
  const [who, setWho] = useState<Who>("anyone");
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState<Job | null>(null);
  const editable = canEdit(trip.role);

  const patchLocal = (fn: (jobs: Job[]) => Job[]) =>
    qc.setQueryData<Job[]>(key, (old) => (old ? fn(old) : old));
  const toggle = useMutation({
    mutationFn: (job: Job) =>
      api.updateJob(trip.id, job.id, { done: !job.done }),
    onMutate: (job) =>
      patchLocal((jobs) =>
        jobs.map((j) => (j.id === job.id ? { ...j, done: !j.done } : j)),
      ),
    onSuccess: (job) =>
      patchLocal((jobs) => jobs.map((j) => (j.id === job.id ? job : j))),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });

  if (jobs.isPending) return <Loading label="Loading jobs" />;
  if (jobs.isError) return <ErrorState error={jobs.error} />;

  const today = todayIso();
  const people = (members.data ?? []).filter((m) => m.role !== "follower");
  const memberFor = (email: string) =>
    members.data?.find((m) => m.email === email);
  const inView = taggedInView(jobs.data).sort(compareJobs);
  const total = inView.length;
  const doneCount = inView.filter((j) => j.done).length;
  const pct = total ? Math.round((doneCount / total) * 100) : 0;

  const matches = (j: Job) =>
    (who === "anyone" ||
      (who === "none"
        ? !j.assigneeEmail
        : j.assigneeEmail === (who === "me" ? me : who))) &&
    (!overdueOnly || isOverdue(j, today));
  const open = inView.filter((j) => !j.done && matches(j));
  const done = inView.filter((j) => j.done && matches(j));
  const activeFilters = (who !== "anyone" ? 1 : 0) + (overdueOnly ? 1 : 0);
  const clearFilters = () => {
    setWho("anyone");
    setOverdueOnly(false);
  };
  // Other people who can take a job.
  const others = people.filter((p) => p.email !== me);

  const row = (job: Job) => (
    <JobRow
      key={job.id}
      job={job}
      trip={trip}
      part={part}
      today={today}
      me={me}
      editable={editable}
      assignee={
        job.assigneeEmail
          ? personName(memberFor(job.assigneeEmail), job.assigneeEmail)
          : null
      }
      onToggle={() => toggle.mutate(job)}
      onOpen={() => setEditing(job)}
    />
  );

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-mint p-5 pr-28 text-[#173d2a]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl">Jobs</h2>
          <span className="font-mono text-sm font-extrabold">
            {total ? `${doneCount} / ${total}` : ""}
          </span>
        </div>
        <p className="mt-0.5 text-sm opacity-85">
          {part
            ? `Things to sort out for ${part.name}, plus jobs for the whole trip.`
            : "Things to sort out, like booking places to stay or organising visas."}
        </p>
        {total > 0 && (
          <div
            className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/75"
            role="progressbar"
            aria-label="Jobs done"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-leaf transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        {pct === 100 && total > 0 && (
          <p className="stamp mt-3 text-ok">All done</p>
        )}
        <svg
          viewBox="0 0 120 100"
          className="absolute -right-2 bottom-0 h-24 w-28"
          aria-hidden
        >
          <circle cx="90" cy="24" r="15" fill="#FFF3C4" />
          <rect x="30" y="22" width="54" height="72" rx="10" fill="#FFFFFF" />
          <rect x="46" y="15" width="22" height="13" rx="5" fill="#FF9F5A" />
          <path
            d="m40 44 5 5 9-10M40 64l5 5 9-10"
            stroke="#7FB77E"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path
            d="M60 45h16M60 65h12M40 84h30"
            stroke="#D0D2DA"
            strokeWidth="5"
            strokeLinecap="round"
          />
        </svg>
      </section>

      {editable && <AddJob key={part?.id ?? "all"} trip={trip} part={part} />}

      {total === 0 ? (
        <EmptyState title="No jobs yet">
          {editable
            ? "Add the first thing to sort out above."
            : "Nothing has been added yet."}
        </EmptyState>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <h3 className="label">
              To do
              {open.length ? (
                <span className="ml-1.5 font-mono">{open.length}</span>
              ) : null}
            </h3>
            <FilterMenu
              label="Filter jobs"
              active={activeFilters}
              onClear={clearFilters}
            >
              <FilterGroup title="Who's doing it">
                <FilterChip
                  pressed={who === "anyone"}
                  onClick={() => setWho("anyone")}
                >
                  Anyone
                </FilterChip>
                <FilterChip pressed={who === "me"} onClick={() => setWho("me")}>
                  Me
                </FilterChip>
                {others.map((p) => (
                  <FilterChip
                    key={p.email}
                    pressed={who === p.email}
                    onClick={() => setWho(p.email)}
                  >
                    {personName(p, p.email)}
                  </FilterChip>
                ))}
                <FilterChip
                  pressed={who === "none"}
                  onClick={() => setWho("none")}
                >
                  No one yet
                </FilterChip>
              </FilterGroup>
              <FilterGroup title="When">
                <FilterChip
                  pressed={overdueOnly}
                  onClick={() => setOverdueOnly(!overdueOnly)}
                >
                  Overdue
                </FilterChip>
              </FilterGroup>
            </FilterMenu>
          </div>

          {open.length ? (
            <ul className="card divide-y divide-rule">{open.map(row)}</ul>
          ) : (
            <p className="card px-4 py-5 text-center text-sm text-muted">
              {activeFilters
                ? "No open jobs match the filter."
                : "Everything's done. Nice."}
            </p>
          )}

          {done.length > 0 && (
            <section>
              <button
                type="button"
                className="label flex min-h-11 items-center gap-1.5 hover:text-ink"
                aria-expanded={showDone}
                onClick={() => setShowDone(!showDone)}
              >
                <svg
                  viewBox="0 0 24 24"
                  className={`h-4 w-4 transition-transform ${showDone ? "rotate-90" : ""}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                >
                  <path d="m9 6 6 6-6 6" />
                </svg>
                Done <span className="font-mono">{done.length}</span>
              </button>
              {showDone && (
                <ul className="card mt-1 divide-y divide-rule">
                  {done.map(row)}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {editing && (
        <JobSheet
          key={editing.id}
          trip={trip}
          job={editing}
          people={people}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function isOverdue(job: Job, today: string) {
  return !job.done && !!job.dueDate && job.dueDate < today;
}

function dueLabel(due: string, today: string) {
  const days = daysBetween(today, due);
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days === -1) return "Due yesterday";
  return `Due ${formatDay(due)}`;
}

function JobRow({
  job,
  trip,
  part,
  today,
  me,
  editable,
  assignee,
  onToggle,
  onOpen,
}: {
  job: Job;
  trip: TripDetail;
  part: TripPart | null;
  today: string;
  me: string;
  editable: boolean;
  assignee: string | null;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const overdue = isOverdue(job, today);
  const hasMeta =
    job.dueDate ||
    assignee ||
    job.notes ||
    job.partIds.some((id) => id !== part?.id);
  return (
    <li className="flex items-center gap-3 px-3">
      <label className="grid min-h-12 cursor-pointer place-items-center">
        <input
          type="checkbox"
          checked={job.done}
          disabled={!editable}
          onChange={onToggle}
          className="peer sr-only"
          aria-label={`${job.title} done`}
        />
        <span
          aria-hidden
          data-on={job.done}
          className="tick peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={3}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m5 12 5 5 9-10" />
          </svg>
        </span>
      </label>
      <button
        type="button"
        onClick={onOpen}
        className="min-h-12 flex-1 py-2.5 text-left"
        aria-label={`${job.title}: ${editable ? "edit" : "details"}`}
      >
        <span className={`block ${job.done ? "text-muted line-through" : ""}`}>
          {job.title}
        </span>
        {hasMeta && (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
            {job.dueDate && !job.done && (
              <span
                className={`font-mono ${overdue ? "font-bold text-warn" : ""}`}
              >
                {overdue
                  ? `Overdue · ${formatDay(job.dueDate)}`
                  : dueLabel(job.dueDate, today)}
              </span>
            )}
            {assignee && (
              <span
                className={job.assigneeEmail === me ? "font-bold text-ink" : ""}
              >
                {job.assigneeEmail === me ? "You" : assignee}
              </span>
            )}
            {job.notes && (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                aria-label="Has notes"
                role="img"
              >
                <path d="M5 6h14M5 12h14M5 18h9" />
              </svg>
            )}
            <PartStamps
              partIds={job.partIds}
              parts={trip.parts}
              hide={part?.id}
            />
          </span>
        )}
      </button>
    </li>
  );
}

function AddJob({ trip, part }: { trip: TripDetail; part: TripPart | null }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const add = useMutation({
    // New jobs go with the part in view; otherwise they're for the whole trip.
    mutationFn: () =>
      api.addJob(trip.id, { title, partIds: part ? [part.id] : [] }),
    onSuccess: (job) => {
      qc.setQueryData<Job[]>(["jobs", trip.id], (old) =>
        old ? [...old, job] : [job],
      );
      setTitle("");
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) add.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input
          className="field flex-1"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Add a job, e.g. Organise visas"
          maxLength={160}
          aria-label="New job"
        />
        <button
          className="btn btn-primary w-12 rounded-[14px] px-0"
          disabled={add.isPending || !title.trim()}
          aria-label="Add job"
        >
          +
        </button>
      </div>
      <FormError error={add.error} />
    </form>
  );
}

function JobSheet({
  trip,
  job,
  people,
  onClose,
}: {
  trip: TripDetail;
  job: Job;
  people: Member[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const editable = canEdit(trip.role);
  const [title, setTitle] = useState(job.title);
  const [notes, setNotes] = useState(job.notes ?? "");
  const [dueDate, setDueDate] = useState(job.dueDate ?? "");
  const [assignee, setAssignee] = useState(job.assigneeEmail ?? "");
  const [partIds, setPartIds] = useState(job.partIds);
  const key = ["jobs", trip.id];
  const save = useMutation({
    mutationFn: () =>
      api.updateJob(trip.id, job.id, {
        title,
        notes: notes || null,
        dueDate: dueDate || null,
        assigneeEmail: assignee || null,
        partIds,
      }),
    onSuccess: (saved) => {
      qc.setQueryData<Job[]>(key, (old) =>
        old?.map((j) => (j.id === saved.id ? saved : j)),
      );
      onClose();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deleteJob(trip.id, job.id),
    onSuccess: () => {
      qc.setQueryData<Job[]>(key, (old) => old?.filter((j) => j.id !== job.id));
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) save.mutate();
  };
  // Keep showing someone who has since left the trip so the job doesn't silently change.
  const options =
    assignee && !people.some((p) => p.email === assignee)
      ? [...people, { email: assignee, name: null } as Member]
      : people;

  return (
    <Sheet title={editable ? "Edit job" : "Job"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl">
            {editable ? "Edit job" : "Job"}
          </h2>
          <CloseButton onClick={onClose} />
        </div>
        <Field label="Job">
          <input
            className="field"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={160}
            disabled={!editable}
            required
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Due">
            <input
              type="date"
              className="field font-mono"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              disabled={!editable}
            />
          </Field>
          <Field label="Who's doing it">
            <select
              className="field"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              disabled={!editable}
            >
              <option value="">No one yet</option>
              {options.map((p) => (
                <option key={p.email} value={p.email}>
                  {personName(p, p.email)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Notes">
          <textarea
            className="field min-h-24"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={2000}
            disabled={!editable}
            placeholder="Links, reference numbers, who to call…"
          />
        </Field>
        {trip.parts.length > 0 && (
          <div>
            <p className="label mb-2">For</p>
            {editable ? (
              <PartPicker
                parts={trip.parts}
                value={partIds}
                onChange={setPartIds}
              />
            ) : (
              <PartStamps partIds={partIds} parts={trip.parts} />
            )}
          </div>
        )}
        <FormError error={save.error ?? remove.error} />
        {editable && (
          <div className="flex items-center justify-between gap-3 pt-1">
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => remove.mutate()}
              disabled={remove.isPending}
            >
              Delete
            </button>
            <button
              className="btn btn-primary"
              disabled={save.isPending || !title.trim()}
            >
              Save
            </button>
          </div>
        )}
      </form>
    </Sheet>
  );
}
