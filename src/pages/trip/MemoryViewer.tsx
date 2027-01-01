import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { planOnDay, type Memory } from "../../../shared/memories";
import type { ItineraryItem, TripDetail } from "../../../shared/types";
import { api, memoryUrl } from "../../lib/api";
import { dayNumber, formatDayMonth, formatTime, formatWeekday } from "../../lib/dates";
import { PlanSelect } from "../../components/PlanSelect";
import { TYPE_TINTS } from "../../components/ItineraryItemView";
import { CloseButton, Sheet } from "../../components/Sheet";
import { FormError } from "../../components/ui";
import { memoriesKey } from "./memoriesQueries";

const chevron = (d: string) => (
  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

/**
 * Full-screen viewer that plays memories like stories: swipe (or use the
 * arrows) to move through them, a progress bar per day at the top.
 */
export function MemoryViewer({
  trip,
  memories,
  start,
  planById,
  editable,
  onClose,
}: {
  trip: TripDetail;
  memories: Memory[];
  start: number;
  planById: Map<string, ItineraryItem>;
  editable: boolean;
  onClose: () => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(start);
  const [editing, setEditing] = useState<Memory | null>(null);
  // Where to open. Kept from the first render, as the list reorders when something changes day.
  const [first] = useState(start);
  const moved = useRef<{ id: string; day: string } | null>(null);
  const m = memories[Math.min(index, memories.length - 1)];

  const go = useCallback((i: number) => {
    const el = track.current;
    if (!el) return;
    const n = Math.max(0, Math.min(i, el.children.length - 1));
    el.scrollTo({ left: n * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (el) el.scrollLeft = first * el.clientWidth;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [first]);

  // Stay on a memory that has just moved to another day, if it's still in this list.
  useEffect(() => {
    const to = moved.current;
    const i = to ? memories.findIndex((x) => x.id === to.id && x.day === to.day) : -1;
    if (i < 0 || !track.current) return;
    moved.current = null;
    track.current.scrollLeft = i * track.current.clientWidth;
  }, [memories]);

  useEffect(() => {
    if (!memories.length) onClose();
  }, [memories.length, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go, onClose, editing]);

  // Pause videos that scroll out of view.
  useEffect(() => {
    track.current?.querySelectorAll("video").forEach((v) => {
      if (Number(v.dataset.index) !== index) v.pause();
    });
  }, [index]);

  if (!m) return null;
  const sameDay = memories.filter((x) => x.day === m.day);
  const pos = sameDay.indexOf(m);
  const n = dayNumber(m.day, trip.startDate, trip.endDate);
  const plan = m.itemId ? planById.get(m.itemId) : undefined;

  return (
    <div className="fixed inset-0 z-50 bg-[#26272f] text-white" role="dialog" aria-modal="true" aria-label="Memories">
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-contain [scrollbar-width:none]"
      >
        {memories.map((x, i) => (
          <div key={x.id} className="relative grid h-full w-full shrink-0 snap-center place-items-center">
            {Math.abs(i - index) <= 2 && <Slide m={x} index={i} active={i === index} />}
          </div>
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/55 to-transparent px-3.5 pb-10 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="flex gap-1" aria-hidden>
          {sameDay.map((x, i) => (
            <span key={x.id} className={`h-1 flex-1 rounded-full ${i <= pos ? "bg-white" : "bg-white/35"}`} />
          ))}
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold opacity-90">{n ? `Day ${n}` : trip.name}</p>
            <p className="text-xl font-extrabold">
              {formatWeekday(m.day).slice(0, 3)} {formatDayMonth(m.day)}
            </p>
          </div>
          {editable && (
            <button type="button" onClick={() => setEditing(m)} className="pointer-events-auto min-h-11 rounded-full bg-white/15 px-4 text-sm font-bold">
              Edit
            </button>
          )}
          <CloseButton onClick={onClose} className="pointer-events-auto bg-white/15 text-white" />
        </div>
      </div>

      {(m.kind !== "note" || plan) && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-16">
          <div className="mx-auto max-w-xl">
            {plan && (
              <Link
                to={`/trips/${trip.id}/day/${m.day}#${plan.id}`}
                onClick={onClose}
                className="pointer-events-auto inline-flex min-h-8 items-center rounded-full px-3 text-xs font-extrabold"
                style={{ background: TYPE_TINTS[plan.type].bg, color: TYPE_TINTS[plan.type].ink }}
              >
                {plan.title}
              </Link>
            )}
            {m.kind !== "note" && m.text && <p className="mt-2 text-xl font-extrabold leading-snug">{m.text}</p>}
            <p className="mt-1.5 text-sm opacity-85">
              {[m.takenTime ? formatTime(m.takenTime) : null, `added by ${m.createdBy.split("@")[0]}`].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
      )}

      <button
        type="button"
        aria-label="Previous"
        onClick={() => go(index - 1)}
        className={`absolute left-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 sm:grid ${index === 0 ? "invisible" : ""}`}
      >
        {chevron("m15 18-6-6 6-6")}
      </button>
      <button
        type="button"
        aria-label="Next"
        onClick={() => go(index + 1)}
        className={`absolute right-2 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/15 sm:grid ${index === memories.length - 1 ? "invisible" : ""}`}
      >
        {chevron("m9 18 6-6-6-6")}
      </button>

      {editing && <EditMemory trip={trip} memory={editing} planById={planById} onMove={(day) => (moved.current = { id: editing.id, day })} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Slide({ m, index, active }: { m: Memory; index: number; active: boolean }) {
  const [full, setFull] = useState(false);
  if (m.kind === "note")
    return (
      <div className="mx-5 w-full max-w-md rounded-3xl bg-butter p-6 text-[#4A3600] shadow-[var(--shadow-soft)]">
        <p className="label mb-2 text-[#6b4f00]">Note</p>
        <p className="whitespace-pre-wrap text-2xl font-bold leading-snug">{m.text}</p>
      </div>
    );
  if (m.kind === "video")
    return (
      <video
        data-index={index}
        src={memoryUrl(m, "full")}
        poster={m.hasThumb ? memoryUrl(m, "thumb") : undefined}
        controls
        playsInline
        preload={active ? "metadata" : "none"}
        className="max-h-full max-w-full"
      />
    );
  return (
    <>
      {/* The small version shows straight away; the original fades in over it. */}
      {m.hasThumb && !full && <img src={memoryUrl(m, "thumb")} alt="" aria-hidden className="absolute inset-0 m-auto max-h-full max-w-full object-contain blur-[2px]" />}
      <img
        src={memoryUrl(m, "full")}
        alt={m.text ?? "Photo"}
        onLoad={() => setFull(true)}
        className={`relative max-h-full max-w-full object-contain transition-opacity duration-300 ${full ? "opacity-100" : "opacity-0"}`}
      />
    </>
  );
}

function EditMemory({
  trip,
  memory: m,
  planById,
  onMove,
  onClose,
}: {
  trip: TripDetail;
  memory: Memory;
  planById: Map<string, ItineraryItem>;
  onMove: (day: string) => void;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState(m.text ?? "");
  const [day, setDay] = useState(m.day);
  const [itemId, setItemId] = useState(m.itemId);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const pickDay = (d: string) => {
    if (!d) return;
    const plan = itemId ? planById.get(itemId) : undefined;
    setDay(d);
    if (plan && !planOnDay(plan, d)) setItemId(null);
  };
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await qc.invalidateQueries({ queryKey: memoriesKey(trip.id) });
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };
  return (
    <div className="text-ink">
      <Sheet title="Edit memory" onClose={onClose}>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api.updateMemory(trip.id, m.id, { text: text || null, day, itemId });
              if (day !== m.day) onMove(day);
            });
          }}
        >
          <div className="flex items-center gap-3">
            <h2 className="flex-1 text-xl font-extrabold">{m.kind === "note" ? "Edit note" : m.kind === "video" ? "Edit video" : "Edit photo"}</h2>
            <CloseButton onClick={onClose} />
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={m.kind === "note" ? 5 : 2}
            maxLength={5000}
            placeholder={m.kind === "note" ? "Your note" : "Add a caption"}
            className="field resize-none"
          />
          <label className="block">
            <span className="label mb-1.5 block">Day</span>
            <input type="date" required value={day} onChange={(e) => pickDay(e.target.value)} className="field font-mono" />
          </label>
          <label className="block">
            <span className="label mb-1.5 block">Attached to</span>
            <PlanSelect plans={[...planById.values()]} day={day} value={itemId} onChange={setItemId} />
          </label>
          <FormError error={error} />
          <div className="flex gap-2">
            {confirmDelete ? (
              <button type="button" className="btn btn-danger flex-1" disabled={busy} onClick={() => run(() => api.deleteMemory(trip.id, m.id))}>
                Yes, delete it
              </button>
            ) : (
              <button type="button" className="btn btn-danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
            {!confirmDelete && (
              <button type="submit" className="btn btn-primary flex-1" disabled={busy || (m.kind === "note" && !text.trim())}>
                Save
              </button>
            )}
          </div>
        </form>
      </Sheet>
    </div>
  );
}
