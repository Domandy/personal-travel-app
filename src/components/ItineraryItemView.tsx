import { lazy, Suspense, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { EXPENSE_CATEGORIES, ITINERARY_TYPE_META, type Expense, type ItineraryItem } from "../../shared/types";
import { daysBetween, formatDay, formatTime } from "../lib/dates";
import { POWERTRAIN_LABELS, STAY_FIELDS, TRAVEL_MODES, activeFields, routeUrl, type DetailField } from "../../shared/travel";
import { formatMoney } from "../../shared/money";
import { TravelIcon } from "./TravelIcon";
import { DocumentList } from "./DocumentList";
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

type Pair = [key: string, label: string, value: string, mono: boolean];

/** Shown elsewhere on the card (journey line, end points, chips), so left out of the tiles. */
const SHOWN_ELSEWHERE = new Set(["distanceKm", "driveTime", "flightNumber", "departTerminal", "arriveTerminal", "source", "vehicleId", "hireCompany", "model", "powertrain"]);

/** Mode-specific details as key/label/value tuples, in the order they are defined. */
function detailPairs(item: ItineraryItem, all = false): Pair[] {
  if (item.type === "stay") return fieldPairs(STAY_FIELDS, item.details ?? {});
  if (!item.mode || !item.details) return [];
  const pairs: Pair[] = [];
  for (const f of activeFields(item.mode, item.details)) {
    const v = item.details[f.key];
    if (v === undefined || v === "") continue;
    if (f.kind === "vehicle") continue;
    if (!all && SHOWN_ELSEWHERE.has(f.key)) continue;
    const text =
      f.kind === "select" ? (f.options!.find((o) => o.value === v)?.label ?? String(v)) : f.kind === "toggle" ? "Yes" : f.unit ? `${v} ${f.unit}` : String(v);
    pairs.push([f.key, f.label, text, !!f.mono || f.kind === "number"]);
  }
  return pairs;
}

function fieldPairs(fields: DetailField[], details: Record<string, unknown>): Pair[] {
  const pairs: Pair[] = [];
  for (const f of fields) {
    const v = details[f.key];
    if (v === undefined || v === "" || v === null) continue;
    const text = f.kind === "select" ? (f.options!.find((o) => o.value === v)?.label ?? String(v)) : f.unit ? `${v} ${f.unit}` : String(v);
    pairs.push([f.key, f.label, text, !!f.mono || f.kind === "number"]);
  }
  return pairs;
}

/** "1" -> "Terminal 1"; "T3" stays "T3". Flight times are local at each end, so no computed duration for planes. */
const terminal = (v: unknown) => (v == null || v === "" ? null : /^\d/.test(String(v)) ? `Terminal ${v}` : String(v));

/** "2h 05m" from start/end times when no duration was entered. */
function durationLabel(item: ItineraryItem): string | null {
  if (!item.startTime || !item.endTime) return null;
  const [sh, sm] = item.startTime.split(":").map(Number);
  const [eh, em] = item.endTime.split(":").map(Number);
  const days = item.endDay && item.endDay !== item.day ? daysBetween(item.day, item.endDay) : 0;
  const min = days * 1440 + eh * 60 + em - (sh * 60 + sm);
  if (min <= 0) return null;
  const h = Math.floor(min / 60);
  return h ? `${h}h ${String(min % 60).padStart(2, "0")}m` : `${min}m`;
}

/** Vehicle, hire company and power as chips. */
function vehicleChips(item: ItineraryItem): { icon: "car" | "bolt" | "fuel" | "key"; text: string }[] {
  const d = item.details ?? {};
  const chips: { icon: "car" | "bolt" | "fuel" | "key"; text: string }[] = [];
  if (d.source === "own") chips.push({ icon: "car", text: item.vehicle?.name ?? (item.mode === "bike" ? "Our bike" : "Our vehicle") });
  if (d.source === "hire") chips.push({ icon: "key", text: [d.hireCompany ? `Hire · ${d.hireCompany}` : "Hire car", d.model].filter(Boolean).join(" · ") });
  if (d.source === "other") chips.push({ icon: "car", text: "Someone else's" });
  const power = (d.powertrain as string | undefined) ?? (d.source === "own" ? item.vehicle?.powertrain : null);
  if (power) chips.push({ icon: power === "ev" ? "bolt" : "fuel", text: POWERTRAIN_LABELS[power] ?? power });
  return chips;
}

const CHIP_ICONS = {
  car: "M5 17H3.5a1 1 0 0 1-1-1v-3.2a1.5 1.5 0 0 1 1.2-1.5L7 10.5l2.4-3.3A2 2 0 0 1 11 6.5h4.3a2 2 0 0 1 1.5.7l2.9 3.4 1.8.5a1.5 1.5 0 0 1 1 1.4V16a1 1 0 0 1-1 1H19M9 17h6M7 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4zM17 19a2 2 0 1 1 0-4 2 2 0 0 1 0 4z",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7z",
  fuel: "M3 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18M3 22h12M6 7h6M15 9h2a2 2 0 0 1 2 2v6a2 2 0 0 0 4 0V8l-3-3",
  key: "M15.5 7.5 19 4M21 2l-2 2 3 3-3 3-3-3M10.6 13.4a5 5 0 1 1-7.07 7.07 5 5 0 0 1 7.07-7.07Z",
};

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
    <Link to={to} className="grid min-h-11 grid-cols-[3.75rem_minmax(0,1fr)] gap-2 py-2.5 hover:bg-paper/60 sm:grid-cols-[4.75rem_minmax(0,1fr)] sm:gap-3">
      <span className="pt-0.5 font-mono text-xs">{item.startTime ? formatTime(item.startTime) : ""}</span>
      <span className="flex min-w-0 items-start justify-between gap-2">
        <span className="flex min-w-0 items-start gap-2 font-medium leading-snug">
          {item.mode && <TravelIcon mode={item.mode} className="mt-0.5 h-4 w-4 shrink-0 text-lilac-ink" />}
          <span className={`min-w-0 break-words ${item.cancelled ? "line-through opacity-60" : ""}`}>{item.title}</span>
          {item.cancelled && <span className="stamp mt-0.5 shrink-0 text-danger">Cancelled</span>}
        </span>
        {/* The timeline dot already carries the type colour, so phones skip the pill. */}
        <span className="hidden shrink-0 sm:inline-flex">
          <TypeStamp type={item.type} />
        </span>
      </span>
    </Link>
  );
}

/** Full card for the single-day view. */
export function ItemCard({ item, editTo, onDay, memories }: { item: ItineraryItem; editTo?: string; onDay?: string; memories?: ReactNode }) {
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
    <article className={`tinted relative rounded-2xl p-4 ${item.cancelled ? "opacity-85 saturate-50" : ""}`} style={{ background: TYPE_TINTS[item.type].bg, color: TYPE_TINTS[item.type].ink }}>
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-white/80">
          {item.mode ? <TravelIcon mode={item.mode} className="h-[22px] w-[22px]" /> : <TypeIcon type={item.type} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-xs font-extrabold tracking-wider opacity-80">{timeLabel(item, onDay)}</p>
          <h3 className={`mt-0.5 text-lg font-extrabold leading-snug ${item.cancelled ? "line-through decoration-2" : ""}`}>
            <span className="sr-only">{ITINERARY_TYPE_META[item.type].label}: </span>
            {item.title}
          </h3>
          {item.cancelled && (
            <span className="stamp mt-1 bg-white/80 text-danger">
              Cancelled{item.expenses?.length ? " · cost kept" : ""}
            </span>
          )}
        </div>
      </div>
      {item.mode && (item.fromPlace || item.toPlace) && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(4.5rem,1.1fr)_minmax(0,1fr)] items-start gap-2 rounded-xl bg-white/75 px-3 py-2.5">
          <PlaceEnd label={TRAVEL_MODES[item.mode].fromLabel} place={item.fromPlace} time={item.startTime} extra={terminal(item.details?.departTerminal)} />
          <JourneyLine
            mode={item.mode}
            top={item.details?.distanceKm ? `${item.details.distanceKm} km` : ((item.details?.flightNumber as string | undefined) ?? null)}
            bottom={(item.details?.driveTime as string | undefined) ?? (item.mode === "plane" ? null : durationLabel(item))}
          />
          <PlaceEnd label={TRAVEL_MODES[item.mode].toLabel} place={item.toPlace} time={item.endTime} extra={terminal(item.details?.arriveTerminal)} right />
        </div>
      )}
      {showMap && mappable && (
        <Suspense fallback={<div className="mt-3 h-56 animate-pulse rounded-xl bg-white/60 sm:h-72" />}>
          <RouteMap from={{ lat: item.fromLat!, lng: item.fromLng! }} to={{ lat: item.toLat!, lng: item.toLng! }} mode={routeMode} ev={ev} />
        </Suspense>
      )}
      {item.type === "stay" && item.endDay && item.endDay !== item.day && (
        <div className="mt-3 grid grid-cols-[minmax(0,1fr)_minmax(4.5rem,1.1fr)_minmax(0,1fr)] items-start gap-2 rounded-xl bg-white/75 px-3 py-2.5">
          <div className="min-w-0">
            <p className="label">Check-in</p>
            <p className="font-bold">{formatDay(item.day)}</p>
            {item.startTime && <p className="font-mono text-sm font-extrabold tabular-nums">from {formatTime(item.startTime)}</p>}
          </div>
          <NightsLine nights={daysBetween(item.day, item.endDay)} />
          <div className="min-w-0 text-right">
            <p className="label">Check-out</p>
            <p className="font-bold">{formatDay(item.endDay)}</p>
            {item.endTime && <p className="font-mono text-sm font-extrabold tabular-nums">by {formatTime(item.endTime)}</p>}
          </div>
        </div>
      )}
      {vehicleChips(item).length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {vehicleChips(item).map((c) => (
            <li key={c.text} className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/70 px-3 text-sm font-semibold">
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d={CHIP_ICONS[c.icon]} />
              </svg>
              {c.text}
            </li>
          ))}
        </ul>
      )}
      {detailPairs(item).length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {detailPairs(item).map(([key, label, value, mono]) => (
            <div key={key} className="min-w-0 rounded-xl bg-white/55 px-3 py-2">
              <dt className="label">{label}</dt>
              <dd className={`truncate font-bold ${mono ? "font-mono tabular-nums" : ""}`}>{value}</dd>
            </div>
          ))}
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
      <DocumentList documents={item.documents ?? []} />
      {memories}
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
function PlaceEnd({ label, place, time, extra, right }: { label: string; place: string | null; time: string | null; extra?: string | null; right?: boolean }) {
  const [head, ...rest] = (place ?? "").split(",").map((p) => p.trim());
  return (
    <div className={`min-w-0 ${right ? "text-right" : ""}`}>
      <p className="label">{label}</p>
      <p className="truncate font-bold" title={place ?? ""}>{head || "—"}</p>
      {rest.length > 0 && <p className="truncate text-xs opacity-75">{rest.filter((r) => !/^australia$/i.test(r)).join(", ")}</p>}
      {time && <p className="mt-1 font-mono text-sm font-extrabold tabular-nums">{formatTime(time)}</p>}
      {extra && <p className="text-xs font-semibold opacity-80">{extra}</p>}
    </div>
  );
}

/** Dotted connector with the mode icon; distance (or flight number) above, duration below. */
function JourneyLine({ mode, top, bottom }: { mode: NonNullable<ItineraryItem["mode"]>; top: string | null; bottom: string | null }) {
  return (
    <div className="flex min-w-0 flex-col items-center pt-1 text-center">
      <span className="min-h-4 font-mono text-xs font-extrabold tabular-nums">{top ?? ""}</span>
      <span className="my-1 flex w-full items-center gap-1.5" aria-hidden>
        <span className="h-0 flex-1 border-t-2 border-dotted border-current opacity-40" />
        <TravelIcon mode={mode} className="h-4 w-4 shrink-0 opacity-70" />
        <span className="h-0 flex-1 border-t-2 border-dotted border-current opacity-40" />
      </span>
      <span className="min-h-4 font-mono text-xs font-semibold tabular-nums opacity-80">{bottom ?? ""}</span>
      {(top || bottom) && <span className="sr-only">{[top, bottom].filter(Boolean).join(", ")}</span>}
    </div>
  );
}

/** Moons along a dotted line, one per night (capped), with the count underneath. */
function NightsLine({ nights }: { nights: number }) {
  const shown = Math.min(nights, 7);
  return (
    <div className="flex min-w-0 flex-col items-center pt-1 text-center">
      <span className="my-1 flex w-full items-center gap-1" aria-hidden>
        <span className="h-0 flex-1 border-t-2 border-dotted border-current opacity-40" />
        {Array.from({ length: shown }, (_, i) => (
          <svg key={i} viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" fill="currentColor" opacity={0.75}>
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
          </svg>
        ))}
        {nights > shown && <span className="text-xs font-bold">+</span>}
        <span className="h-0 flex-1 border-t-2 border-dotted border-current opacity-40" />
      </span>
      <span className="font-mono text-xs font-extrabold tabular-nums">
        {nights} {nights === 1 ? "night" : "nights"}
      </span>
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
