import { useEffect } from "react";
import { Link, useLocation, useOutletContext, useParams } from "react-router";
import { canEdit, type TripWithRole } from "../../../shared/types";
import { dayNumber, formatDayMonth, formatWeekday, todayIso, tripDays } from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { ItemCard } from "../../components/ItineraryItemView";
import { useItinerary } from "./itineraryQueries";

export function Day() {
  const trip = useOutletContext<TripWithRole>();
  const { date } = useParams();
  const day = date!;
  const { hash } = useLocation();
  const items = useItinerary(trip.id);

  useEffect(() => {
    if (hash && items.data) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [hash, items.data]);

  if (items.isPending) return <Loading />;
  if (items.isError) return <ErrorState error={items.error} />;

  const days = tripDays(trip.startDate, trip.endDate, items.data.map((i) => i.day));
  const idx = days.indexOf(day);
  const prev = idx > 0 ? days[idx - 1] : null;
  const next = idx >= 0 && idx < days.length - 1 ? days[idx + 1] : null;
  const list = items.data.filter((i) => i.day === day || (i.endDay && i.day < day && i.endDay >= day));
  const n = dayNumber(day, trip.startDate, trip.endDate);
  const base = `/trips/${trip.id}`;
  const editable = canEdit(trip.role);
  // Up to five days around the current one for the day picker.
  const at = Math.max(0, idx);
  const from = Math.max(0, Math.min(at - 2, days.length - 5));
  const strip = idx >= 0 ? days.slice(from, from + 5) : [day];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link to={base} className="inline-flex min-h-11 items-center gap-1 font-bold">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          Whole trip
        </Link>
        <span className="rounded-full bg-soft px-3 py-1.5 font-mono text-xs font-extrabold uppercase tracking-wider">
          {n ? `Day ${n} of ${days.length}` : "Outside trip dates"}
          {day === todayIso() ? " · Today" : ""}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[1.75rem] font-extrabold leading-tight tracking-tight">
            {formatWeekday(day)}, {formatDayMonth(day)}
          </h2>
          <p className="mt-0.5 text-muted">
            {list.length === 0 ? "Nothing planned" : `${list.length} plan${list.length === 1 ? "" : "s"}`}
          </p>
        </div>
        {editable && (
          <Link to={`${base}/itinerary/new?day=${day}`} className="btn btn-accent shrink-0">
            + Add
          </Link>
        )}
      </div>

      <nav aria-label="Days" className="flex items-center gap-1.5">
        <Link to={prev ? `${base}/day/${prev}` : "#"} aria-disabled={!prev} aria-label="Previous day" className={`grid h-11 w-8 shrink-0 place-items-center text-muted ${prev ? "" : "pointer-events-none opacity-30"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
        <ol className="flex flex-1 justify-between gap-1">
          {strip.map((d) => {
            const on = d === day;
            const inTrip = dayNumber(d, trip.startDate, trip.endDate) != null;
            return (
              <li key={d}>
                <Link
                  to={`${base}/day/${d}`}
                  aria-current={on ? "date" : undefined}
                  aria-label={`${formatWeekday(d)} ${formatDayMonth(d)}`}
                  className={`flex h-[3.25rem] w-11 flex-col items-center justify-center rounded-full font-mono leading-none transition-colors ${
                    on ? "bg-tangerine text-[#3f2a1a] shadow-[0_6px_14px_rgb(255_159_90/0.45)]" : inTrip ? "bg-ink text-white" : "bg-card text-muted shadow-[inset_0_0_0_1px_var(--color-line-strong)]"
                  }`}
                >
                  <span className="text-[0.625rem] font-bold uppercase">{formatWeekday(d).slice(0, 2)}</span>
                  <span className="mt-0.5 text-base font-extrabold">{Number(d.slice(8, 10))}</span>
                </Link>
              </li>
            );
          })}
        </ol>
        <Link to={next ? `${base}/day/${next}` : "#"} aria-disabled={!next} aria-label="Next day" className={`grid h-11 w-8 shrink-0 place-items-center text-muted ${next ? "" : "pointer-events-none opacity-30"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m9 18 6-6-6-6" />
          </svg>
        </Link>
      </nav>

      {list.length === 0 ? (
        <EmptyState title="A free day">{editable ? "Nothing planned yet. Add something, or enjoy the space." : "Nothing planned yet."}</EmptyState>
      ) : (
        <ol className="space-y-3">
          {list.map((item) => (
            <li key={item.id} id={item.id} className="scroll-mt-24">
              <ItemCard item={item} onDay={day} editTo={editable ? `${base}/itinerary/${item.id}` : undefined} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
