import { Link, useOutletContext } from "react-router";
import { canEdit, type ItineraryItem, type TripWithRole } from "../../../shared/types";
import { dayNumber, formatDay, formatWeekday, todayIso, tripDays } from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { ItemRow } from "../../components/ItineraryItemView";
import { useItinerary } from "./itineraryQueries";

export function Itinerary() {
  const trip = useOutletContext<TripWithRole>();
  const items = useItinerary(trip.id);
  if (items.isPending) return <Loading label="Loading itinerary" />;
  if (items.isError) return <ErrorState error={items.error} />;

  const byDay = new Map<string, ItineraryItem[]>();
  for (const item of items.data) byDay.set(item.day, [...(byDay.get(item.day) ?? []), item]);
  const days = tripDays(trip.startDate, trip.endDate, [...byDay.keys()]);
  const editable = canEdit(trip.role);
  const today = todayIso();
  const base = `/trips/${trip.id}`;

  if (days.length === 0) {
    return (
      <EmptyState title="Nothing planned yet">
        {editable ? (
          <>
            <p>Add trip dates in Settings to get a day-by-day plan, or just start adding things.</p>
            <Link to={`${base}/itinerary/new`} className="btn btn-accent mt-4">
              + Add to itinerary
            </Link>
          </>
        ) : (
          "Check back once the plans start coming together."
        )}
      </EmptyState>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="label">
          {items.data.length} plan{items.data.length === 1 ? "" : "s"} over {days.length} day{days.length === 1 ? "" : "s"}
        </p>
        <div className="flex gap-2">
          {days.includes(today) && (
            <Link to={`${base}/day/${today}`} className="btn min-h-9 text-sm">
              Today
            </Link>
          )}
          {editable && (
            <Link to={`${base}/itinerary/new`} className="btn btn-accent min-h-9 text-sm">
              + Add
            </Link>
          )}
        </div>
      </div>
      <ol className="space-y-4">
        {groupEmptyDays(days, byDay).map((group) => {
          if (group.kind === "empty") {
            const [first, last] = [group.days[0], group.days[group.days.length - 1]];
            const n1 = dayNumber(first, trip.startDate, trip.endDate);
            const n2 = dayNumber(last, trip.startDate, trip.endDate);
            const hasToday = group.days.includes(today);
            return (
              <li key={first} className="flex items-center justify-between gap-3 rounded-2xl bg-soft px-4 py-3">
                <Link to={`${base}/day/${hasToday ? today : first}`} className="min-w-0">
                  <span className="font-mono text-xs font-extrabold tracking-wider text-muted">
                    {n1 && n2 ? `DAYS ${String(n1).padStart(2, "0")}–${String(n2).padStart(2, "0")}` : "EXTRA"}
                  </span>
                  <span className="block font-mono text-sm">
                    {formatDay(first)} – {formatDay(last)} <span className="text-muted">· nothing planned yet</span>
                  </span>
                </Link>
                {editable && (
                  <Link to={`${base}/itinerary/new?day=${first}`} className="label shrink-0 hover:text-ink">
                    + Add
                  </Link>
                )}
              </li>
            );
          }
          const day = group.days[0];
          const list = byDay.get(day) ?? [];
          const n = dayNumber(day, trip.startDate, trip.endDate);
          const isToday = day === today;
          return (
            <li key={day} className={`card overflow-hidden ${isToday ? "ring-2 ring-tangerine ring-offset-2 ring-offset-paper" : ""}`}>
              <Link to={`${base}/day/${day}`} className="flex min-h-12 items-center justify-between gap-3 border-b border-rule px-4 py-2.5">
                <span className="flex items-baseline gap-3">
                  <span className="rounded-full bg-cream px-2 py-0.5 font-mono text-xs font-extrabold tracking-wider text-[#6b4f00]">{n ? `DAY ${String(n).padStart(2, "0")}` : "EXTRA"}</span>
                  <span className="text-lg font-extrabold">{formatWeekday(day)}</span>
                </span>
                <span className="font-mono text-sm">
                  {isToday && <span className="stamp mr-2 text-[#9a4a06]">Today</span>}
                  {formatDay(day)} →
                </span>
              </Link>
              {list.length ? (
                <div className="divide-y divide-rule px-4">
                  {list.map((item) => (
                    <ItemRow key={item.id} item={item} to={`${base}/day/${day}#${item.id}`} />
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-between px-4 py-3 text-sm text-muted">
                  <span>Nothing planned</span>
                  {editable && (
                    <Link to={`${base}/itinerary/new?day=${day}`} className="label hover:text-ink">
                      + Add
                    </Link>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

type DayGroup = { kind: "day" | "empty"; days: string[] };

/** Runs of two or more empty days collapse into one row so the plan stays scannable. */
function groupEmptyDays(days: string[], byDay: Map<string, ItineraryItem[]>): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const day of days) {
    const empty = !byDay.has(day);
    const last = groups[groups.length - 1];
    if (empty && last?.kind === "empty") last.days.push(day);
    else groups.push({ kind: empty ? "empty" : "day", days: [day] });
  }
  return groups.map((g) => (g.kind === "empty" && g.days.length === 1 ? { kind: "day", days: g.days } : g));
}
