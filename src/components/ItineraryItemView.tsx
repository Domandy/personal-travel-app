import { lazy, Suspense, useState } from "react";
import { Link } from "react-router";
import { EXPENSE_CATEGORIES, ITINERARY_TYPE_META, type Expense, type ItineraryItem } from "../../shared/types";
import { daysBetween, formatDay, formatTime } from "../lib/dates";
import { POWERTRAIN_LABELS, STAY_FIELDS, TRAVEL_MODES, activeFields, routeUrl, type DetailField } from "../../shared/travel";
import { formatMoney } from "../../shared/money";
import { TravelIcon } from "./TravelIcon";
import { useMapsStatus } from "./PlaceInput";

const RouteMap = lazy(() => import("./RouteMap"));
const ROAD_MODES = ["car", "bike", "walk", "bus"];

const TYPE_COLORS: Record<ItineraryItem["type"], string> = {
  travel: "text-lilac-ink",
  activity: "text-[#9a4a06]",
  food: "text-[#6b4f00]",
  stay: "text-forest",
  note: "text-muted",
};

/** Card tint and text colour per item type. */
export const TYPE_TINTS: Record<ItineraryItem["type"], { bg: string; ink: string }> = {
  travel: { bg: "#EEEBFF", ink: "#3B3170" },
  activity: { bg: "#FFE3CF", ink: "#3F2A1A" },
  food: { bg: "#FFF3C4", ink: "#4A3600" },
  stay: { bg: "#DDEFD9", ink: "#173D2A" },
  note: { bg: "#F2F2F5", ink: "#3F414E" },
};

export function TypeStamp({ type }: { type: ItineraryItem["type"] }) {
  return (
    <span className={`stamp ${TYPE_COLORS[type]}`} title={ITINERARY_TYPE_META[type].label}>
      {ITINERARY_TYPE_META[type].code}
    </span>
  );
}

function stayLabel(item: ItineraryItem, onDay?: string) {
  const out = item.endDay ?? item.day;
  const nights = Math.max(1, daysBetween(item.day, out));
  const n = `${nights} ${nights === 1 ? "night" : "nights"}`;
  if (onDay && onDay === out && onDay !== item.day) return `Check out${item.endTime ? ` by ${formatTime(item.endTime)}` : ""}`;
  if (onDay && onDay !== item.day) return `Night ${daysBetween(item.day, onDay) + 1} of ${nights}`;
  return `Check in${item.startTime ? ` from ${formatTime(item.startTime)}` : ""} · ${n}`;
}

function timeLabel(item: ItineraryItem, onDay?: string) {
  if (item.type === "stay") return stayLabel(item, onDay);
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
  if (item.type === "stay") {
    const pairs = fieldPairs(STAY_FIELDS, item.details ?? {});
    if (item.endDay && item.endDay !== item.day) {
      pairs.unshift(["Check-out", `${formatDay(item.endDay)}${item.endTime ? ` ${formatTime(item.endTime)}` : ""}`, true]);
    }
    return pairs;
  }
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

function fieldPairs(fields: DetailField[], details: Record<string, unknown>): [string, string, boolean][] {
  const pairs: [string, string, boolean][] = [];
  for (const f of fields) {
    const v = details[f.key];
    if (v === undefined || v === "" || v === null) continue;
    const text = f.kind === "select" ? (f.options!.find((o) => o.value === v)?.label ?? String(v)) : f.unit ? `${v} ${f.unit}` : String(v);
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
    <div className="mt-3 rounded-xl bg-white/70 px-3 py-2">
      {expenses.length > 1 && (
        <ul className="mb-2 space-y-1 border-b border-black/10 pb-2 text-sm">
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
    <Link to={to} className="grid min-h-11 grid-cols-[4.75rem_1fr] gap-3 py-2.5 hover:bg-paper/60">
      <span className={`pt-0.5 font-mono text-xs ${item.startTime ? "" : "text-muted"}`}>
        {item.startTime ? formatTime(item.startTime) : "—"}
      </span>
      <span className="min-w-0">
        <span className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-start gap-2 font-medium leading-snug">
            {item.mode && <TravelIcon mode={item.mode} className="mt-0.5 h-4 w-4 shrink-0 text-lilac-ink" />}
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
  const maps = item.location
    ? item.fromLat != null && item.fromLng != null && !item.mode
      ? `https://www.google.com/maps/search/?api=1&query=${item.fromLat},${item.fromLng}`
      : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.location)}`
    : null;
  return (
    <article className="tinted relative rounded-2xl p-4" style={{ background: TYPE_TINTS[item.type].bg, color: TYPE_TINTS[item.type].ink }}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white/80">
          {item.mode ? <TravelIcon mode={item.mode} className="h-[22px] w-[22px]" /> : <TypeIcon type={item.type} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs font-extrabold tracking-wider opacity-80">{timeLabel(item, onDay)}</p>
          <h3 className="mt-0.5 text-lg font-extrabold leading-snug"><span className="sr-only">{ITINERARY_TYPE_META[item.type].label}: </span>{item.title}</h3>
        </div>
      </div>
      {item.mode && (item.fromPlace || item.toPlace) && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 rounded-xl bg-white/75 px-3 py-2.5">
          <PlaceEnd label={TRAVEL_MODES[item.mode].fromLabel} place={item.fromPlace} time={item.startTime} />
          <span className="mt-5 flex items-center gap-1 opacity-50" aria-hidden>
            <span className="h-px w-3 border-t-2 border-dotted border-current sm:w-8" />
            <TravelIcon mode={item.mode} className="h-4 w-4" />
            <span className="h-px w-3 border-t-2 border-dotted border-current sm:w-8" />
          </span>
          <PlaceEnd label={TRAVEL_MODES[item.mode].toLabel} place={item.toPlace} time={item.endTime} right />
        </div>
      )}
      {showMap && mappable && (
        <Suspense fallback={<div className="mt-3 h-56 animate-pulse rounded-xl bg-white/60 sm:h-72" />}>
          <RouteMap from={{ lat: item.fromLat!, lng: item.fromLng! }} to={{ lat: item.toLat!, lng: item.toLng! }} mode={routeMode} ev={ev} />
        </Suspense>
      )}
      {(detailPairs(item).length > 0 || (item.vehicle?.powertrain && !item.details?.powertrain)) && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {detailPairs(item).map(([label, value, mono]) => (
            <div key={label} className="min-w-0 rounded-xl bg-white/55 px-3 py-2">
              <dt className="label">{label}</dt>
              <dd className={`truncate font-bold ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
            </div>
          ))}
          {item.vehicle?.powertrain && !item.details?.powertrain && (
            <div className="min-w-0 rounded-xl bg-white/55 px-3 py-2">
              <dt className="label">Power</dt>
              <dd className="truncate font-bold">{POWERTRAIN_LABELS[item.vehicle.powertrain]}</dd>
            </div>
          )}
        </dl>
      )}
      {item.location && (
        <a href={maps!} target="_blank" rel="noreferrer" className="mt-3 flex min-h-11 items-center gap-2 rounded-xl bg-white/75 px-3 py-2 text-sm">
          <PinIcon />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{item.location.split(",")[0]}</span>
            {item.location.includes(",") && <span className="block truncate opacity-75">{item.location.split(",").slice(1).join(",").trim()}</span>}
          </span>
          <span className="shrink-0 text-xs font-bold opacity-70">Map ↗</span>
        </a>
      )}
      {item.notes && (
        <div className="mt-3 rounded-xl border border-dashed border-black/15 px-3 py-2">
          <p className="label">Notes</p>
          <p className="whitespace-pre-wrap text-[0.95rem]">{item.notes}</p>
        </div>
      )}
      <CostList expenses={item.expenses ?? []} />
      {(item.confirmation || item.url || editTo || mappable || (item.mode && item.fromPlace && item.toPlace)) && (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-black/10 pt-3">
          {item.confirmation && (
            <span className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-dashed border-black/20 px-2.5 text-sm">
              <span className="label">Ref</span>
              <span className="font-mono font-bold tracking-wide">{item.confirmation}</span>
            </span>
          )}
          {mappable && (
            <button type="button" onClick={() => setShowMap((v) => !v)} aria-expanded={showMap} className={ACTION}>
              {showMap ? "Hide map" : ev ? "Map & chargers" : "Map"}
            </button>
          )}
          {item.mode && item.fromPlace && item.toPlace && ROAD_MODES.includes(item.mode) && (
            <a href={routeUrl(item.fromPlace, item.toPlace, item.mode, item)} target="_blank" rel="noreferrer" className={ACTION}>
              Directions ↗
            </a>
          )}
          {item.url && (
            <a href={item.url} target="_blank" rel="noreferrer" className={ACTION}>
              Booking ↗
            </a>
          )}
          {editTo && (
            <Link to={editTo} className="ml-auto inline-flex min-h-11 items-center rounded-full bg-white/90 px-4 text-sm font-bold">
              Edit
            </Link>
          )}
        </div>
      )}
    </article>
  );
}

const ACTION = "inline-flex min-h-11 items-center rounded-full bg-white/60 px-3.5 text-sm font-semibold hover:bg-white/90";

/** One end of a journey: label, place (first part bold), rest of the address, and time. */
function PlaceEnd({ label, place, time, right }: { label: string; place: string | null; time: string | null; right?: boolean }) {
  const [head, ...rest] = (place ?? "").split(",").map((p) => p.trim());
  return (
    <div className={`min-w-0 ${right ? "text-right" : ""}`}>
      <p className="label">{label}</p>
      <p className="truncate font-bold" title={place ?? ""}>{head || "—"}</p>
      {rest.length > 0 && <p className="truncate text-xs opacity-75">{rest.filter((r) => !/^australia$/i.test(r)).join(", ")}</p>}
      {time && <p className="mt-1 font-mono text-sm font-extrabold tabular-nums">{formatTime(time)}</p>}
    </div>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 opacity-75" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

const TYPE_ICON_PATHS: Record<ItineraryItem["type"], string> = {
  travel: "M4 12h14M13 6l6 6-6 6",
  activity: "M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z",
  food: "M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7",
  stay: "M2 4v16M2 8h18a2 2 0 0 1 2 2v10M2 17h20M6 8v9",
  note: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5",
};

function TypeIcon({ type }: { type: ItineraryItem["type"] }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-[22px] w-[22px]" aria-hidden>
      <path d={TYPE_ICON_PATHS[type]} />
    </svg>
  );
}
