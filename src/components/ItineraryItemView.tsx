import { lazy, Suspense, useState } from "react";
import { Link } from "react-router";
import { EXPENSE_CATEGORIES, ITINERARY_TYPE_META, type Expense, type ItineraryItem } from "../../shared/types";
import { formatDay, formatTime } from "../lib/dates";
import { POWERTRAIN_LABELS, TRAVEL_MODES, activeFields, routeUrl } from "../../shared/travel";
import { formatMoney } from "../../shared/money";
import { TravelIcon } from "./TravelIcon";
import { useMapsStatus } from "./PlaceInput";

const RouteMap = lazy(() => import("./RouteMap"));
const ROAD_MODES = ["car", "bike", "walk", "bus"];

const TYPE_COLORS: Record<ItineraryItem["type"], string> = {
  travel: "text-[#2F6F8F]",
  activity: "text-accent-ink",
  food: "text-[#6E7F3A]",
  stay: "text-[#7A4B6E]",
  note: "text-muted",
};

export function TypeStamp({ type }: { type: ItineraryItem["type"] }) {
  return (
    <span className={`stamp ${TYPE_COLORS[type]}`} title={ITINERARY_TYPE_META[type].label}>
      {ITINERARY_TYPE_META[type].code}
    </span>
  );
}

function timeLabel(item: ItineraryItem, onDay?: string) {
  if (!item.startTime) return item.endDay && onDay && onDay !== item.day ? `Continues from ${formatDay(item.day)}` : "Any time";
  if (onDay && onDay !== item.day) {
    const from = `${formatDay(item.day)} ${formatTime(item.startTime)}`;
    return item.endTime && item.endDay === onDay ? `${from} – ${formatTime(item.endTime)} today` : `${from} (continues)`;
  }
  const end = item.endTime ? formatTime(item.endTime) : null;
  const endDay = item.endDay && item.endDay !== item.day ? ` ${formatDay(item.endDay)}` : "";
  return end ? `${formatTime(item.startTime)} – ${end}${endDay}` : formatTime(item.startTime);
}

function routeLine(item: ItineraryItem) {
  if (!item.mode || (!item.fromPlace && !item.toPlace)) return null;
  return `${item.fromPlace ?? "?"} → ${item.toPlace ?? "?"}`;
}

/** Mode-specific details as label/value pairs, in the order they are defined. */
function detailPairs(item: ItineraryItem): [string, string, boolean][] {
  if (!item.mode || !item.details) return [];
  const pairs: [string, string, boolean][] = [];
  for (const f of activeFields(item.mode, item.details)) {
    const v = item.details[f.key];
    if (v === undefined || v === "") continue;
    if (f.kind === "vehicle") continue;
    if (f.key === "source" && v === "own") {
      pairs.push([f.label, item.vehicle?.name ?? (item.mode === "bike" ? "Our bike" : "Our vehicle"), false]);
      continue;
    }
    const text =
      f.kind === "select" ? (f.options!.find((o) => o.value === v)?.label ?? String(v)) : f.kind === "toggle" ? "Yes" : f.unit ? `${v} ${f.unit}` : String(v);
    pairs.push([f.label, text, !!f.mono || f.kind === "number"]);
  }
  return pairs;
}

/** Totals per currency, e.g. "€85.50 + A$40.00". */
export function expenseTotals(expenses: Expense[]) {
  const by = new Map<string, number>();
  for (const e of expenses) by.set(e.currency, (by.get(e.currency) ?? 0) + e.amountMinor);
  return [...by.entries()].map(([cur, minor]) => formatMoney(minor, cur)).join(" + ");
}

function CostList({ expenses }: { expenses: Expense[] }) {
  if (!expenses.length) return null;
  const unpaid = expenses.some((e) => !e.paid);
  return (
    <div className="mt-3 rounded-lg bg-paper/70 px-3 py-2">
      {expenses.length > 1 && (
        <ul className="mb-2 space-y-1 border-b border-dashed border-rule pb-2 text-sm">
          {expenses.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate">
                {e.label || EXPENSE_CATEGORIES[e.category]}
                {!e.paid && <span className="ml-2 font-mono text-[0.65rem] uppercase tracking-wider text-warn">to pay</span>}
              </span>
              <span className="font-mono">{formatMoney(e.amountMinor, e.currency)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="label">{expenses.length > 1 ? "Total" : expenses[0].label || EXPENSE_CATEGORIES[expenses[0].category]}</span>
        <span className="flex items-center gap-2 font-mono">
          {expenseTotals(expenses)}
          <span className={`stamp ${unpaid ? "text-warn" : "text-ok"}`}>{unpaid ? (expenses.every((e) => !e.paid) ? "To pay" : "Part paid") : "Paid"}</span>
        </span>
      </div>
    </div>
  );
}

/** Compact row for the whole-trip list. */
export function ItemRow({ item, to }: { item: ItineraryItem; to: string }) {
  return (
    <Link to={to} className="grid grid-cols-[4.75rem_1fr] gap-3 py-2.5 hover:bg-paper/60">
      <span className={`pt-0.5 font-mono text-xs ${item.startTime ? "" : "text-muted"}`}>
        {item.startTime ? formatTime(item.startTime) : "—"}
      </span>
      <span className="min-w-0">
        <span className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-start gap-2 font-medium leading-snug">
            {item.mode && <TravelIcon mode={item.mode} className="mt-0.5 h-4 w-4 shrink-0 text-[#2F6F8F]" />}
            <span>{item.title}</span>
          </span>
          <TypeStamp type={item.type} />
        </span>
        {routeLine(item) ? (
          <span className="block truncate font-mono text-xs text-muted">{routeLine(item)}</span>
        ) : (
          item.location && <span className="block truncate text-sm text-muted">{item.location}</span>
        )}
      </span>
    </Link>
  );
}

/** Full card for the single-day view. */
export function ItemCard({ item, editTo, onDay }: { item: ItineraryItem; editTo?: string; onDay?: string }) {
  const [showMap, setShowMap] = useState(false);
  const status = useMapsStatus();
  const mappable =
    !!status?.enabled && !!item.mode && ROAD_MODES.includes(item.mode) &&
    item.fromLat != null && item.fromLng != null && item.toLat != null && item.toLng != null;
  const ev = !!status?.chargers && (item.details?.powertrain === "ev" || (!item.details?.powertrain && item.vehicle?.powertrain === "ev"));
  const routeMode = item.mode === "bike" && item.details?.bikeType === "ebike" ? "ebike" : (item.mode ?? "car");
  const maps = item.location ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location)}` : null;
  return (
    <article className="card relative p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-sm">{timeLabel(item, onDay)}</p>
        <TypeStamp type={item.type} />
      </div>
      <h3 className="mt-1 flex items-start gap-2 font-display text-xl leading-snug">
        {item.mode && <TravelIcon mode={item.mode} className="mt-1 h-5 w-5 shrink-0 text-[#2F6F8F]" />}
        <span>{item.title}</span>
      </h3>
      {item.mode && (item.fromPlace || item.toPlace) && (
        <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-lg bg-paper/70 px-3 py-2">
          <div className="min-w-0">
            <p className="label">{TRAVEL_MODES[item.mode].fromLabel}</p>
            <p className="truncate font-medium" title={item.fromPlace ?? ""}>{item.fromPlace?.split(",")[0] ?? "—"}</p>
          </div>
          <span className="text-muted">→</span>
          <div className="min-w-0 text-right">
            <p className="label">{TRAVEL_MODES[item.mode].toLabel}</p>
            <p className="truncate font-medium" title={item.toPlace ?? ""}>{item.toPlace?.split(",")[0] ?? "—"}</p>
          </div>
        </div>
      )}
      {showMap && mappable && (
        <Suspense fallback={<div className="mt-3 h-56 animate-pulse rounded-lg border border-line bg-paper sm:h-72" />}>
          <RouteMap from={{ lat: item.fromLat!, lng: item.fromLng! }} to={{ lat: item.toLat!, lng: item.toLng! }} mode={routeMode} ev={ev} />
        </Suspense>
      )}
      {detailPairs(item).length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          {detailPairs(item).map(([label, value, mono]) => (
            <div key={label} className="min-w-0">
              <dt className="label">{label}</dt>
              <dd className={`truncate ${mono ? "font-mono text-sm" : ""}`}>{value}</dd>
            </div>
          ))}
          {item.vehicle?.powertrain && !item.details?.powertrain && (
            <div>
              <dt className="label">Power</dt>
              <dd>{POWERTRAIN_LABELS[item.vehicle.powertrain]}</dd>
            </div>
          )}
        </dl>
      )}
      {item.location && (
        <a href={maps!} target="_blank" rel="noreferrer" className="mt-1 block text-sm text-muted underline decoration-rule underline-offset-4">
          {item.location}
        </a>
      )}
      {item.notes && <p className="mt-3 whitespace-pre-wrap text-[0.95rem]">{item.notes}</p>}
      <CostList expenses={item.expenses ?? []} />
      {(item.confirmation || item.url || editTo || (item.mode && item.fromPlace && item.toPlace)) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t-[1.5px] border-dashed border-rule pt-3">
          {item.confirmation && (
            <span className="font-mono text-xs">
              <span className="label">Ref</span> {item.confirmation}
            </span>
          )}
          {mappable && (
            <button type="button" onClick={() => setShowMap((v) => !v)} aria-expanded={showMap} className="label min-h-11 underline underline-offset-4">
              {showMap ? "Hide map" : ev ? "Map & chargers" : "Map"}
            </button>
          )}
          {item.mode && item.fromPlace && item.toPlace && ROAD_MODES.includes(item.mode) && (
            <a href={routeUrl(item.fromPlace, item.toPlace, item.mode, item)} target="_blank" rel="noreferrer" className="label underline underline-offset-4">
              Route ↗
            </a>
          )}
          {item.url && (
            <a href={item.url} target="_blank" rel="noreferrer" className="label underline underline-offset-4">
              Open link ↗
            </a>
          )}
          {editTo && (
            <Link to={editTo} className="label ml-auto hover:text-ink">
              Edit
            </Link>
          )}
        </div>
      )}
    </article>
  );
}
