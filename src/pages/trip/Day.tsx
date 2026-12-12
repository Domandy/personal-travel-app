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

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link to={base} className="label">
          ← Whole trip
        </Link>
        {editable && (
          <Link to={`${base}/itinerary/new?day=${day}`} className="btn btn-accent min-h-9 text-sm">
            + Add
          </Link>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Link to={prev ? `${base}/day/${prev}` : "#"} aria-disabled={!prev} aria-label="Previous day" className={`btn h-11 w-11 p-0 ${prev ? "" : "pointer-events-none opacity-30"}`}>
          ←
        </Link>
        <div className="text-center">
          <p className="label">{n ? `Day ${n} of ${days.length}` : "Outside trip dates"}{day === todayIso() ? " · Today" : ""}</p>
          <h2 className="font-display text-3xl leading-tight">{formatWeekday(day)}</h2>
          <p className="font-mono text-sm">{formatDayMonth(day)}</p>
        </div>
        <Link to={next ? `${base}/day/${next}` : "#"} aria-disabled={!next} aria-label="Next day" className={`btn h-11 w-11 p-0 ${next ? "" : "pointer-events-none opacity-30"}`}>
          →
        </Link>
      </div>

      {list.length === 0 ? (
        <EmptyState title="A free day">{editable ? "Nothing planned yet. Add something, or enjoy the space." : "Nothing planned yet."}</EmptyState>
      ) : (
        <ol className="relative space-y-4 border-l-[1.5px] border-dashed border-ink/30 pl-4">
          {list.map((item) => (
            <li key={item.id} id={item.id} className="relative scroll-mt-24">
              <span className="absolute -left-[1.42rem] top-5 h-3 w-3 rounded-full border-[1.5px] border-ink bg-accent" />
              <ItemCard item={item} onDay={day} editTo={editable ? `${base}/itinerary/${item.id}` : undefined} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
