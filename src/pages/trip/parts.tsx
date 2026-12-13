import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { tripColor } from "../../../shared/palette";
import { partsSpan, planInParts, taggedFor, type TripPart } from "../../../shared/parts";
import type { TripDetail } from "../../../shared/types";
import { formatDay } from "../../lib/dates";

/** Which part of the trip is in focus. null = everything this person can see. */
const PartContext = createContext<{ trip: TripDetail; partId: string | null; setPartId: (id: string | null) => void } | null>(null);

const storageKey = (tripId: string) => `trip:${tripId}:part`;

/**
 * Keeps the chosen part per trip (so it sticks while moving between sections),
 * and lets a link pick one with ?part=<id>.
 */
export function PartProvider({ trip, children }: { trip: TripDetail; children: ReactNode }) {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get("part");
  const [stored, setStored] = useState<string | null>(() => fromUrl ?? localStorage.getItem(storageKey(trip.id)));
  useEffect(() => {
    if (!fromUrl) return;
    setStored(fromUrl);
    localStorage.setItem(storageKey(trip.id), fromUrl);
    params.delete("part");
    setParams(params, { replace: true });
  }, [fromUrl, trip.id, params, setParams]);
  const valid = trip.parts.some((p) => p.id === stored) ? stored : null;
  // Someone on just one part always sees that part.
  const partId = valid ?? (trip.partScope && trip.parts.length === 1 ? trip.parts[0].id : null);
  const setPartId = (id: string | null) => {
    setStored(id);
    if (id) localStorage.setItem(storageKey(trip.id), id);
    else localStorage.removeItem(storageKey(trip.id));
  };
  return <PartContext.Provider value={{ trip, partId, setPartId }}>{children}</PartContext.Provider>;
}

export interface PartView {
  trip: TripDetail;
  /** The part in focus, if any. */
  part: TripPart | null;
  /** The trip as seen through the chosen part: its dates become the part's dates. */
  viewTrip: TripDetail;
  setPartId: (id: string | null) => void;
  /** Itinerary plans in view. */
  plansInView: <T extends { day: string; endDay: string | null; partIds: string[] }>(plans: T[]) => T[];
  /** Tagged things (packing etc.) in view: untagged ones are for the whole trip. */
  taggedInView: <T extends { partIds: string[] }>(items: T[]) => T[];
}

export function usePartView(): PartView {
  const ctx = useContext(PartContext);
  if (!ctx) throw new Error("usePartView needs a PartProvider");
  const { trip, partId, setPartId } = ctx;
  const part = trip.parts.find((p) => p.id === partId) ?? null;
  const viewTrip = part ? { ...trip, ...partsSpan([part]) } : trip;
  return {
    trip,
    part,
    viewTrip,
    setPartId,
    plansInView: (plans) => (part ? plans.filter((p) => planInParts(p, [part])) : plans),
    taggedInView: (items) => (part ? items.filter((i) => taggedFor(i.partIds, [part.id])) : items),
  };
}

/** Pills under the trip banner for switching between the whole trip and its parts. */
export function PartSwitcher() {
  const { trip, part, setPartId } = usePartView();
  if (!trip.parts.length) return null;
  if (trip.partScope && trip.parts.length === 1) return null;
  const allLabel = trip.partScope ? "All my parts" : "Whole trip";
  return (
    <nav aria-label="Parts of the trip" className="-mx-4 overflow-x-auto px-4">
      <ul className="flex gap-2 pb-1">
        <li>
          <button
            type="button"
            aria-pressed={!part}
            onClick={() => setPartId(null)}
            className={`flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-bold ${!part ? "bg-ink text-white" : "bg-card text-ink shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
          >
            {allLabel}
          </button>
        </li>
        {trip.parts.map((p) => {
          const on = part?.id === p.id;
          return (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => setPartId(p.id)}
                className={`flex min-h-11 items-center gap-2 whitespace-nowrap rounded-full pl-3 pr-4 text-sm font-bold ${on ? "bg-ink text-white" : "bg-card text-ink shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
              >
                <PartDot part={p} />
                {p.name}
                <span className={`hidden font-mono text-xs font-semibold tabular-nums sm:inline ${on ? "text-white/75" : "text-muted"}`}>
                  {formatDay(p.startDate)} – {formatDay(p.endDate)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function PartDot({ part }: { part: Pick<TripPart, "color"> }) {
  return <span aria-hidden className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white" style={{ background: tripColor(part.color).hex }} />;
}

/** Small pill naming a part, tinted with its colour. */
export function PartStamp({ part }: { part: TripPart }) {
  const c = tripColor(part.color);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: c.sky, color: "#3F414E" }}>
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: c.deep }} />
      {part.name}
    </span>
  );
}

/** Stamps for the parts an item is tagged with (nothing when untagged). */
export function PartStamps({ partIds, parts, hide }: { partIds: string[]; parts: TripPart[]; hide?: string | null }) {
  const shown = parts.filter((p) => partIds.includes(p.id) && p.id !== hide);
  if (!shown.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {shown.map((p) => (
        <PartStamp key={p.id} part={p} />
      ))}
    </span>
  );
}

/** Toggle chips to tag something with parts. None selected = the whole trip. */
export function PartPicker({
  parts,
  value,
  onChange,
  noneLabel = "Whole trip",
  label = "Parts",
}: {
  parts: TripPart[];
  value: string[];
  onChange: (v: string[]) => void;
  noneLabel?: string;
  label?: string;
}) {
  if (!parts.length) return null;
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      <button
        type="button"
        aria-pressed={value.length === 0}
        onClick={() => onChange([])}
        className={`min-h-10 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${value.length === 0 ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
      >
        {noneLabel}
      </button>
      {parts.map((p) => {
        const on = value.includes(p.id);
        return (
          <button
            type="button"
            key={p.id}
            aria-pressed={on}
            onClick={() => toggle(p.id)}
            className={`flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full pl-2.5 pr-3.5 text-sm font-semibold ${on ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
          >
            <PartDot part={p} />
            {p.name}
          </button>
        );
      })}
    </div>
  );
}
