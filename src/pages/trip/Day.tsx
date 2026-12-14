import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { canEdit } from "../../../shared/types";
import { dayNumber, formatDayMonth, formatWeekday, todayIso, tripDays } from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { ItemCard } from "../../components/ItineraryItemView";
import { useItinerary, useWeather } from "./itineraryQueries";
import { DayWeatherBadge, WeatherCredit } from "../../components/Weather";
import { DayCalendar } from "./DayCalendar";
import { PartStamps, usePartView } from "./parts";
import { useMemoriesInView } from "./memoriesQueries";
import { MemoryStrip } from "../../components/MemoryStrip";
import { AddMemories } from "./AddMemories";
import { MemoryViewer } from "./MemoryViewer";
import type { Memory } from "../../../shared/memories";

export function Day() {
  const { viewTrip: trip, part, plansInView } = usePartView();
  const { date } = useParams();
  const day = date!;
  const { hash } = useLocation();
  const items = useItinerary(trip.id);
  const weather = useWeather(trip.id);
  const mem = useMemoriesInView();
  const [adding, setAdding] = useState<{ itemId: string | null } | null>(null);
  const [viewing, setViewing] = useState<Memory | null>(null);

  useEffect(() => {
    if (hash && items.data) document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" });
  }, [hash, items.data]);

  if (items.isPending) return <Loading />;
  if (items.isError) return <ErrorState error={items.error} />;

  const plans = plansInView(items.data);
  const days = tripDays(trip.startDate, trip.endDate, plans.map((i) => i.day));
  const idx = days.indexOf(day);
  const prev = idx > 0 ? days[idx - 1] : null;
  const next = idx >= 0 && idx < days.length - 1 ? days[idx + 1] : null;
  const list = plans.filter((i) => i.day === day || (i.endDay && i.day < day && i.endDay >= day));
  const n = dayNumber(day, trip.startDate, trip.endDate);
  const dayWeather = weather.data?.days[day];
  const base = `/trips/${trip.id}`;
  const editable = canEdit(trip.role);
  // Memories are for days that have happened.
  const canAddMemories = editable && day <= todayIso();
  const dayMemories = mem.memories.filter((m) => m.day === day);
  const forPlan = (id: string) => dayMemories.filter((m) => m.itemId === id);
  const planIds = new Set(list.map((i) => i.id));
  const loose = dayMemories.filter((m) => !m.itemId || !planIds.has(m.itemId));
  // A week around the current day for the day picker.
  const at = Math.max(0, idx);
  const from = Math.max(0, Math.min(at - 3, days.length - 7));
  const strip = idx >= 0 ? days.slice(from, from + 7) : [day];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <Link to={base} className="inline-flex min-h-11 items-center gap-1 font-bold">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
          {part ? part.name : "Whole trip"}
        </Link>
        <span className="rounded-full bg-soft px-3 py-1.5 font-mono text-xs font-extrabold uppercase tracking-wider">
          {n ? `Day ${n} of ${days.length}` : part ? "Outside this part" : "Outside trip dates"}
          {day === todayIso() ? " · Today" : ""}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3">
        <DayCalendar day={day} days={days} base={base} />
        <div className="ml-auto shrink-0">
          <DayWeatherBadge weather={dayWeather} />
        </div>
        {editable && (
          <Link
            to={`${base}/itinerary/new?day=${day}`}
            className="group flex h-11 w-11 shrink-0 items-center justify-center"
            aria-label={`Add to ${formatWeekday(day)} ${formatDayMonth(day)}`}
            title="Add to this day"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong text-lg font-bold leading-none text-muted transition group-hover:border-ink group-hover:bg-ink group-hover:text-white">
              +
            </span>
          </Link>
        )}
      </div>

      <nav aria-label="Days" className="flex items-center gap-1">
        <Link to={prev ? `${base}/day/${prev}` : "#"} aria-disabled={!prev} aria-label="Previous day" className={`grid h-11 w-8 shrink-0 place-items-center text-muted ${prev ? "" : "pointer-events-none opacity-30"}`}>
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
        <ol className="flex flex-1 justify-between rounded-2xl bg-ink/[0.04] p-1">
          {strip.map((d) => {
            const on = d === day;
            const inTrip = dayNumber(d, trip.startDate, trip.endDate) != null;
            return (
              <li key={d} className="flex-1">
                <Link
                  to={`${base}/day/${d}`}
                  aria-current={on ? "date" : undefined}
                  aria-label={`${formatWeekday(d)} ${formatDayMonth(d)}`}
                  className={`flex min-h-[3.25rem] flex-col items-center justify-center rounded-xl leading-none tabular-nums transition ${
                    on ? "bg-card shadow-[0_2px_8px_rgb(63_65_78/0.1)]" : "hover:bg-card/60"
                  } ${inTrip || on ? "" : "opacity-50"}`}
                >
                  <span className={`text-[0.6875rem] font-semibold ${on ? "text-ink" : "text-muted"}`}>{formatWeekday(d).slice(0, 1)}</span>
                  <span className={`mt-1 text-base ${on ? "font-extrabold" : "font-semibold"}`}>{Number(d.slice(8, 10))}</span>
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
              <ItemCard
                item={item}
                onDay={day}
                editTo={editable ? `${base}/itinerary/${item.id}` : undefined}
                memories={
                  <MemoryStrip
                    label={`Memories from ${item.title}`}
                    memories={forPlan(item.id)}
                    onOpen={setViewing}
                    onAdd={canAddMemories ? () => setAdding({ itemId: item.id }) : undefined}
                  />
                }
              />
              {item.partIds.length > 0 && (
                <div className="mt-1.5 flex justify-end">
                  <PartStamps partIds={item.partIds} parts={trip.parts} hide={part?.id} />
                </div>
              )}
            </li>
          ))}
        </ol>
      )}

      {(loose.length > 0 || (canAddMemories && list.length === 0)) && (
        <section aria-label="More from this day">
          <p className="label">{list.length ? "More from this day" : "Memories"}</p>
          <MemoryStrip label="More from this day" memories={loose} onOpen={setViewing} onAdd={canAddMemories ? () => setAdding({ itemId: null }) : undefined} />
        </section>
      )}

      {dayWeather?.status === "ok" && <WeatherCredit />}

      {adding && <AddMemories trip={trip} plans={plans} day={day} itemId={adding.itemId} onClose={() => setAdding(null)} />}
      {viewing && (
        <MemoryViewer
          trip={trip}
          memories={dayMemories}
          start={Math.max(0, dayMemories.indexOf(viewing))}
          planById={mem.planById}
          editable={editable}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
