import { Link } from "react-router";
import { canEdit, type ItineraryItem } from "../../../shared/types";
import {
  addDays,
  dayNumber,
  formatDay,
  parseDay,
  formatWeekday,
  todayIso,
  tripDays,
} from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { ItemRow, TYPE_TINTS } from "../../components/ItineraryItemView";

/** Day tabs cycle through the brand colours; text colours keep ≥ 4.5:1 contrast. */
const TAB_COLOURS = [
  { bg: "#DDEFD9", ink: "#173D2A" },
  { bg: "#FFE3CF", ink: "#5A2E10" },
  { bg: "#FFF0B3", ink: "#4A3600" },
  { bg: "#E4DEFF", ink: "#3B3170" },
];
const TODAY_TAB = { bg: "#FF9F5A", ink: "#3F1E06" };
import { useItinerary, useWeather } from "./itineraryQueries";
import { TabWeather, WeatherCredit } from "../../components/Weather";
import { PartStamp, usePartView } from "./parts";
import { Fragment } from "react";

export function Itinerary() {
  const { viewTrip: trip, part, plansInView } = usePartView();
  const items = useItinerary(trip.id);
  const weather = useWeather(trip.id);
  if (items.isPending) return <Loading label="Loading itinerary" />;
  if (items.isError) return <ErrorState error={items.error} />;

  const plans = plansInView(items.data);
  const byDay = new Map<string, ItineraryItem[]>();
  for (const item of plans)
    byDay.set(item.day, [...(byDay.get(item.day) ?? []), item]);
  // Stays carry over to the nights after check-in, so those days aren't "empty".
  const staying = new Map<string, ItineraryItem[]>();
  for (const item of plans) {
    if (item.type !== "stay" || !item.endDay || item.endDay <= item.day)
      continue;
    for (let d = addDays(item.day, 1); d <= item.endDay; d = addDays(d, 1))
      staying.set(d, [...(staying.get(d) ?? []), item]);
  }
  const days = tripDays(trip.startDate, trip.endDate, [...byDay.keys()]);
  const busy = new Set([
    ...byDay.keys(),
    ...[...staying.keys()].filter((d) => days.includes(d)),
  ]);
  const editable = canEdit(trip.role);
  const today = todayIso();
  const base = `/trips/${trip.id}`;

  if (days.length === 0) {
    return (
      <EmptyState
        title={
          part ? `Nothing planned for ${part.name} yet` : "Nothing planned yet"
        }
      >
        {editable ? (
          <>
            <p>
              Add trip dates in Settings to get a day-by-day plan, or just start
              adding things.
            </p>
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
      {days.includes(today) && (
        <div className="flex justify-end">
          <Link to={`${base}/day/${today}`} className="btn min-h-9 text-sm">
            Today
          </Link>
        </div>
      )}
      <ol className="space-y-3">
        {groupEmptyDays(days, busy).map((group) => {
          // On the whole trip, mark where each part begins.
          const starting = part
            ? []
            : trip.parts.filter(
                (p) =>
                  group.days.includes(p.startDate) ||
                  (group.days[0] === days[0] && p.startDate < days[0]),
              );
          const row = renderGroup(group);
          return starting.length ? (
            <Fragment key={group.days[0]}>
              <li
                className="flex flex-wrap items-center gap-2 pt-2"
                aria-label="Part starts"
              >
                {starting.map((p) => (
                  <PartStamp key={p.id} part={p} />
                ))}
                {starting.length === 1 && (
                  <span className="text-xs font-semibold text-muted">
                    {formatDay(starting[0].startDate)} –{" "}
                    {formatDay(starting[0].endDate)}
                  </span>
                )}
              </li>
              {row}
            </Fragment>
          ) : (
            row
          );
        })}
      </ol>
      {Object.values(weather.data?.days ?? {}).some((w) => w.status === "ok") && <WeatherCredit />}
    </div>
  );

  function renderGroup(group: DayGroup) {
    if (group.kind === "empty") {
      const [first, last] = [group.days[0], group.days[group.days.length - 1]];
      const n1 = dayNumber(first, trip.startDate, trip.endDate);
      const n2 = dayNumber(last, trip.startDate, trip.endDate);
      const hasToday = group.days.includes(today);
      return (
        <li
          key={first}
          className="grid grid-cols-[3.75rem_1fr] overflow-hidden sm:grid-cols-[4.5rem_1fr] rounded-2xl border border-dashed border-line-strong"
        >
          <Link
            to={`${base}/day/${hasToday ? today : first}`}
            className="flex flex-col items-center justify-center bg-soft py-3 text-muted"
          >
            <span className="text-[0.65rem] font-extrabold tracking-[0.14em]">
              DAYS
            </span>
            <span className="font-mono text-base font-extrabold tabular-nums leading-tight">
              {n1 && n2 ? `${n1}–${n2}` : "—"}
            </span>
          </Link>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <Link
              to={`${base}/day/${hasToday ? today : first}`}
              className="min-w-0 text-sm"
            >
              <span className="font-mono tabular-nums">
                {formatDay(first)} – {formatDay(last)}
              </span>
              <span className="block text-muted">
                Free days, nothing planned yet
              </span>
            </Link>
            {editable && (
              <Link
                to={`${base}/itinerary/new?day=${first}`}
                className="label flex min-h-11 shrink-0 items-center hover:text-ink"
              >
                + Add
              </Link>
            )}
          </div>
        </li>
      );
    }
    const day = group.days[0];
    const list = byDay.get(day) ?? [];
    const stays = staying.get(day) ?? [];
    const n = dayNumber(day, trip.startDate, trip.endDate);
    const isToday = day === today;
    const tab = isToday
      ? TODAY_TAB
      : TAB_COLOURS[days.indexOf(day) % TAB_COLOURS.length];
    return (
      <li
        key={day}
        className={`card grid grid-cols-[3.75rem_1fr] overflow-hidden sm:grid-cols-[4.5rem_1fr] ${isToday ? "ring-2 ring-tangerine ring-offset-2 ring-offset-paper" : ""}`}
      >
        <div
          className="flex flex-col items-center py-3"
          style={{ background: tab.bg, color: tab.ink }}
        >
          <Link
            to={`${base}/day/${day}`}
            className="flex flex-col items-center"
            aria-label={`${n ? `Day ${n}, ` : ""}${formatWeekday(day)} ${formatDay(day)}`}
          >
            <span className="text-xs font-extrabold uppercase tracking-[0.12em]">
              {formatWeekday(day).slice(0, 3)}
            </span>
            <span className="font-mono text-3xl font-extrabold tabular-nums leading-none">
              {Number(day.slice(8, 10))}
            </span>
            <span className="mt-0.5 text-xs font-extrabold uppercase tracking-[0.12em]">
              {parseDay(day).toLocaleDateString(undefined, {
                month: "short",
                timeZone: "UTC",
              })}
            </span>
            <span className="mt-2 rounded-full bg-white/70 px-2 py-0.5 text-[0.65rem] font-bold">
              {isToday ? "Today" : n ? `Day ${n}` : "Extra"}
            </span>
          </Link>
          <TabWeather weather={weather.data?.days[day]} />
        </div>
        <div
          className={`relative min-w-0 px-3 pt-2 sm:px-4 ${editable ? "pb-10" : "pb-2"}`}
        >
          {stays.map((s) => (
            <Link
              key={s.id}
              to={`${base}/day/${day}#${s.id}`}
              className="my-2 flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-semibold"
              style={{
                background: TYPE_TINTS.stay.bg,
                color: TYPE_TINTS.stay.ink,
              }}
            >
              <BedIcon />
              <span className="truncate">
                {s.endDay === day ? "Check out · " : "Staying at "}
                {s.title}
              </span>
            </Link>
          ))}
          {list.length > 0 ? (
            <ol className="relative ml-1 border-l-2 border-dotted border-line-strong">
              {list.map((item) => (
                <li key={item.id} className="relative pl-4">
                  <span
                    aria-hidden
                    className="absolute -left-[7px] top-4 h-3 w-3 rounded-full ring-2 ring-card"
                    style={{ background: TYPE_TINTS[item.type].ink }}
                  />
                  <ItemRow item={item} to={`${base}/day/${day}#${item.id}`} />
                </li>
              ))}
            </ol>
          ) : (
            !stays.length && (
              <p className="py-3 text-sm text-muted">Nothing planned</p>
            )
          )}
          {editable && (
            <Link
              to={`${base}/itinerary/new?day=${day}`}
              className="group absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center"
              aria-label={`Add to ${formatWeekday(day)} ${formatDay(day)}`}
              title="Add to this day"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full border border-line-strong text-base font-bold leading-none text-muted transition group-hover:border-ink group-hover:bg-ink group-hover:text-white">
                +
              </span>
            </Link>
          )}
        </div>
      </li>
    );
  }
}

type DayGroup = { kind: "day" | "empty"; days: string[] };

/** Runs of two or more empty days collapse into one row so the plan stays scannable. */
function groupEmptyDays(days: string[], busy: Set<string>): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const day of days) {
    const empty = !busy.has(day);
    const last = groups[groups.length - 1];
    if (empty && last?.kind === "empty") last.days.push(day);
    else groups.push({ kind: empty ? "empty" : "day", days: [day] });
  }
  return groups.map((g) =>
    g.kind === "empty" && g.days.length === 1
      ? { kind: "day", days: g.days }
      : g,
  );
}

function BedIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9" />
    </svg>
  );
}
