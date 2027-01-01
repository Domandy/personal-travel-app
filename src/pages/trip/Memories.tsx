import { useState } from "react";
import { MEMORY_FILTERS, MEMORY_FILTER_LABELS, memoryFilters, type Memory, type MemoryFilter } from "../../../shared/memories";
import { canEdit } from "../../../shared/types";
import { dayNumber, formatDayMonth, formatWeekday } from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { MemoryThumb } from "../../components/MemoryThumb";
import { TYPE_TINTS } from "../../components/ItineraryItemView";
import { usePartView } from "./parts";
import { useMemoriesInView } from "./memoriesQueries";
import { AddMemories } from "./AddMemories";
import { MemoryViewer } from "./MemoryViewer";
import { MoveMemories } from "./MoveMemories";

const FILTER_TINT: Partial<Record<MemoryFilter, { bg: string; ink: string }>> = {
  activity: TYPE_TINTS.activity,
  food: TYPE_TINTS.food,
  stay: TYPE_TINTS.stay,
  travel: TYPE_TINTS.travel,
  note: { bg: "#FFF0B3", ink: "#4A3600" },
};

/** Every photo, video and note on the trip, by day, filtered by part and by kind of plan. */
export function Memories() {
  const { viewTrip: trip } = usePartView();
  const { isPending, error, memories, plans, planById } = useMemoriesInView();
  const [filter, setFilter] = useState<MemoryFilter>("all");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  /** Ids ticked while choosing several to move; null when not choosing. */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const [moving, setMoving] = useState(false);
  const editable = canEdit(trip.role);

  const filtersOf = (m: Memory) => memoryFilters(m, m.itemId ? planById.get(m.itemId)?.type : null);
  const counts: Record<MemoryFilter, number> = { all: memories.length, activity: 0, food: 0, stay: 0, travel: 0, note: 0 };
  for (const m of memories) for (const f of filtersOf(m)) counts[f]++;
  const shown = filter === "all" ? memories : memories.filter((m) => filtersOf(m).includes(filter));
  const byDay = new Map<string, Memory[]>();
  for (const m of shown) byDay.set(m.day, [...(byDay.get(m.day) ?? []), m]);
  const days = [...byDay.entries()];
  const chosen = picked ? shown.filter((m) => picked.has(m.id)) : [];
  const pick = (list: Memory[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const m of list) on ? next.add(m.id) : next.delete(m.id);
      return next;
    });

  if (isPending) return <Loading />;
  if (error) return <ErrorState error={error} />;

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold">Memories</h2>
        {editable && !picked && (
          <div className="flex gap-2">
            {memories.length > 0 && (
              <button type="button" className="btn" onClick={() => setPicked(new Set())}>
                Select
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
              <span aria-hidden className="text-lg leading-none">+</span> Add
            </button>
          </div>
        )}
      </div>

      {memories.length > 0 && (
        <nav aria-label="Filter memories" className="-mx-4 overflow-x-auto px-4">
          <ul className="flex gap-2 pb-1">
            {MEMORY_FILTERS.filter((f) => f === "all" || counts[f] > 0).map((f) => {
              const on = filter === f;
              const t = FILTER_TINT[f];
              return (
                <li key={f}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(f)}
                    className="flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-bold"
                    style={on ? { background: "var(--color-ink)", color: "#fff" } : t ? { background: t.bg, color: t.ink } : { background: "var(--color-card)", boxShadow: "inset 0 0 0 1px var(--color-line)" }}
                  >
                    {MEMORY_FILTER_LABELS[f]}
                    <span className="font-mono text-xs font-semibold tabular-nums opacity-75">{counts[f]}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      {memories.length === 0 ? (
        <EmptyState title="No memories yet">
          {editable
            ? "Add photos, videos and notes during or after the trip. They're sorted into days and plans by when they were taken."
            : "Photos, videos and notes from the trip will show up here."}
          {editable && (
            <div className="mt-4">
              <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
                Add memories
              </button>
            </div>
          )}
        </EmptyState>
      ) : (
        <div className="space-y-5">
          {days.map(([day, list]) => {
            const n = dayNumber(day, trip.startDate, trip.endDate);
            const allPicked = !!picked && list.every((m) => picked.has(m.id));
            return (
              <section key={day} aria-label={`${formatWeekday(day)} ${formatDayMonth(day)}`}>
                <div className="sticky top-0 z-10 -mx-4 flex items-baseline gap-2 bg-paper/95 px-4 py-2 backdrop-blur">
                  <h3 className="text-lg font-extrabold">
                    {formatWeekday(day).slice(0, 3)} {formatDayMonth(day)}
                  </h3>
                  {n && <span className="text-sm font-semibold text-muted">Day {n}</span>}
                  {picked ? (
                    <button type="button" onClick={() => pick(list, !allPicked)} className="-my-2 ml-auto min-h-11 pl-4 text-sm font-bold underline underline-offset-2">
                      {allPicked ? "Clear day" : `Select all ${list.length}`}
                    </button>
                  ) : (
                    <span className="ml-auto font-mono text-xs font-semibold text-muted tabular-nums">{list.length}</span>
                  )}
                </div>
                <ul className="grid grid-cols-3 gap-1 sm:grid-cols-4 sm:gap-1.5">
                  {list.map((m) => (
                    <li key={m.id}>
                      <button
                        type="button"
                        onClick={() => (picked ? pick([m], !picked.has(m.id)) : setViewing(shown.indexOf(m)))}
                        aria-pressed={picked ? picked.has(m.id) : undefined}
                        className="relative block w-full"
                        aria-label={m.kind === "note" ? `Note: ${m.text}` : `${m.kind === "video" ? "Video" : "Photo"}${m.text ? `: ${m.text}` : ""}`}
                      >
                        <MemoryThumb memory={m} planType={m.itemId ? planById.get(m.itemId)?.type : null} showType={filter === "all"} rounded="rounded-lg" />
                        {picked && (
                          <>
                            {picked.has(m.id) && <span aria-hidden className="absolute inset-0 rounded-lg bg-white/35 ring-[3px] ring-inset ring-leaf" />}
                            <span aria-hidden data-on={picked.has(m.id)} className={`tick absolute right-1.5 top-1.5 text-sm font-extrabold ${picked.has(m.id) ? "" : "bg-white/85"}`}>
                              {picked.has(m.id) ? "✓" : ""}
                            </span>
                          </>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Takes the place of the bottom nav while choosing. */}
      {picked && (
        <div className="fixed inset-x-0 bottom-0 z-[45] bg-card pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 shadow-[0_-8px_30px_rgb(63_65_78/0.12)]">
          <div className="mx-auto flex max-w-md items-center gap-2 px-4">
            <p className="flex-1 font-bold tabular-nums" aria-live="polite">
              {chosen.length ? `${chosen.length} selected` : "Tap to select"}
            </p>
            <button type="button" className="btn" onClick={() => setPicked(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={!chosen.length} onClick={() => setMoving(true)}>
              Change day
            </button>
          </div>
        </div>
      )}
      {moving && (
        <MoveMemories
          trip={trip}
          memories={chosen}
          plans={[...planById.values()]}
          onClose={() => setMoving(false)}
          onMoved={() => {
            setMoving(false);
            setPicked(null);
          }}
        />
      )}

      {adding && <AddMemories trip={trip} plans={plans} onClose={() => setAdding(false)} />}
      {viewing != null && (
        <MemoryViewer trip={trip} memories={shown} start={viewing} planById={planById} editable={editable} onClose={() => setViewing(null)} />
      )}
    </div>
  );
}
