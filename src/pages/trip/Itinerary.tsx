import { Link } from "react-router";
import { canEdit, type ItineraryItem } from "../../../shared/types";
import {
  dayNumber,
  formatDay,
  formatTime,
  parseDay,
  formatWeekday,
  todayIso,
  tripDays,
} from "../../lib/dates";
import { EmptyState, ErrorState, Loading } from "../../components/ui";
import { ItemRow, TYPE_TINTS } from "../../components/ItineraryItemView";
import { TravelIcon } from "../../components/TravelIcon";
import { carriedPlans, groupDays, type DayGroup } from "../../lib/overview";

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
  const days = tripDays(trip.startDate, trip.endDate, [...byDay.keys()]);
  // Stays and other plans over several days carry on after they start, so those days aren't "empty".
  const carried = carriedPlans(plans, days);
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
        {groupDays(days, byDay, carried).map((group) => {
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
    if (group.kind !== "day") {
      const [first, last] = [group.days[0], group.days[group.days.length - 1]];
      const n1 = dayNumber(first, trip.startDate, trip.endDate);
      const n2 = dayNumber(last, trip.startDate, trip.endDate);
      const hasToday = group.days.includes(today);
      const ongoing = carried.get(first) ?? [];
      return (
        <li
          key={first}
          className={`grid grid-cols-[3.75rem_1fr] overflow-hidden sm:grid-cols-[4.5rem_1fr] rounded-2xl ${ongoing.length ? "card" : "border border-dashed border-line-strong"}`}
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
          <div className="min-w-0 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <Link
                to={`${base}/day/${hasToday ? today : first}`}
                className="min-w-0 text-sm"
              >
                <span className="font-mono tabular-nums">
                  {formatDay(first)} – {formatDay(last)}
                </span>
                {!ongoing.length && (
                  <span className="block text-muted">
                    Free days, nothing planned yet
                  </span>
                )}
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
            {ongoing.map((p) => (
              <CarriedPill key={p.id} item={p} day={first} to={`${base}/day/${hasToday ? today : first}#${p.id}`} />
            ))}
          </div>
        </li>
      );
    }
    const day = group.days[0];
    const list = byDay.get(day) ?? [];
    const ongoing = carried.get(day) ?? [];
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
          {ongoing.map((p) => (
            <CarriedPill key={p.id} item={p} day={day} to={`${base}/day/${day}#${p.id}`} />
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
            !ongoing.length && (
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

/** A plan that started on an earlier day: a stay, a long activity, an overnight flight. */
function CarriedPill({ item, day, to }: { item: ItineraryItem; day: string; to: string }) {
  const last = item.endDay === day;
  const at = item.endTime ? ` ${formatTime(item.endTime)}` : "";
  const lead =
    item.type === "stay"
      ? last ? "Check out · " : "Staying at "
      : last ? `${item.type === "travel" ? "Arrives" : "Finishes"}${at} · ` : "Continues · ";
  return (
    <Link
      to={to}
      className="my-2 flex min-h-9 items-center gap-2 rounded-[1.125rem] px-3 py-1.5 text-sm font-semibold leading-snug"
      style={{ background: TYPE_TINTS[item.type].bg, color: TYPE_TINTS[item.type].ink }}
    >
      {item.type === "stay" && <BedIcon />}
      {item.mode && <TravelIcon mode={item.mode} className="h-4 w-4 shrink-0" />}
      <span className="min-w-0 break-words">
        {lead}
        {item.title}
      </span>
    </Link>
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
