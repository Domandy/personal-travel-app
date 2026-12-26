import { NavLink, useLocation } from "react-router";
import type { TripDetail } from "../../../shared/types";
import { can, type Permission } from "../../../shared/permissions";

const ICONS = {
  itinerary: "M3 6h4M3 12h4M3 18h4M10 6h11M10 12h11M10 18h7",
  // Clipboard with a tick.
  jobs: "M9 4h6v3H9zM9 5.5H7a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7.5a2 2 0 0 0-2-2h-2M9 14l2 2 4-4.5",
  // Coin with a dollar sign: money.
  costs: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM14.8 9.2A3.2 3.2 0 0 0 12 8c-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2a3.2 3.2 0 0 1-2.8-1.2M12 6.5V8M12 16.8v1.7",
  // Rolling suitcase: pull handle, body with a strap, two wheels.
  packing: "M10 7.5V3h4v4.5M8 7.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V9.5a2 2 0 0 1 2-2zM6 12.5h12M9 21.5h.01M15 21.5h.01",
  // Photo with a sun and hills.
  memories: "M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM21 16l-5-5-9 9",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
} as const;

/** Each section keeps its own palette colour, like the day tabs. Text colours keep ≥ 4.5:1 contrast. */
const TINTS = {
  itinerary: { bg: "#DDEFD9", on: "#7FB77E", ink: "#173D2A" },
  jobs: { bg: "#D6EFE6", on: "#8ED1B6", ink: "#0F3B2C" },
  costs: { bg: "#FFE3CF", on: "#FFC08F", ink: "#5A2E10" },
  packing: { bg: "#FFF0B3", on: "#F5C45E", ink: "#4A3600" },
  memories: { bg: "#FFE3CF", on: "#FFB27A", ink: "#5A2E10" },
  people: { bg: "#E4DEFF", on: "#B4A9F0", ink: "#2E2560" },
  settings: { bg: "#F2F2F5", on: "#D0D2DA", ink: "#3F414E" },
} as const;

type Key = keyof typeof ICONS;

/** Stroke follows the label: regular weight → 2, the active (extrabold) label → 2.5. */
function Icon({ k, on = false, className = "h-[22px] w-[22px]" }: { k: Key; on?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${on ? "icon-strong" : "icon"} ${className}`} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[k]} />
    </svg>
  );
}

/** The permission each section needs; sections are hidden unless allowed. */
export const SECTION_PERMISSION: Record<Key, Permission> = {
  itinerary: "itinerary:view",
  jobs: "jobs:view",
  costs: "costs:view",
  packing: "packing:view",
  memories: "memories:view",
  people: "people:view",
  settings: "trip:manage",
};

function useSections(trip: TripDetail) {
  const { pathname } = useLocation();
  const base = `/trips/${trip.id}`;
  const all: { key: Key; to: string; label: string; end?: boolean }[] = [
    { key: "itinerary", to: base, label: "Itinerary", end: true },
    { key: "jobs", to: `${base}/jobs`, label: "Jobs" },
    { key: "costs", to: `${base}/costs`, label: "Costs" },
    { key: "packing", to: `${base}/packing`, label: "Packing" },
    { key: "memories", to: `${base}/memories`, label: "Memories" },
    { key: "people", to: `${base}/people`, label: "People" },
    { key: "settings", to: `${base}/settings`, label: "Settings" },
  ];
  const list = all.filter((s) => can(trip, SECTION_PERMISSION[s.key]));
  // Day pages and the plan editor belong to the itinerary.
  const active = (s: (typeof list)[number], isActive: boolean) => isActive || (!!s.end && /\/(day|itinerary)\//.test(pathname));
  return { list, active };
}

/** The trip's sections live in a bottom nav on every screen size. */
export function TripBottomNav({ trip }: { trip: TripDetail }) {
  const { list, active } = useSections(trip);
  // Followers may only have the itinerary; a nav with one button adds nothing.
  if (list.length < 2) return null;
  return (
    <nav
      aria-label="Trip sections"
      className="fixed inset-x-0 bottom-0 z-40 bg-card/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgb(63_65_78/0.08)] backdrop-blur"
    >
      <ul className="mx-auto flex max-w-md justify-around">
        {list.map((s) => (
          <li key={s.key}>
            <NavLink to={s.to} end={s.end} className="flex min-w-14 flex-col items-center gap-1 text-xs font-semibold text-muted sm:min-w-16">
              {({ isActive }) => {
                const on = active(s, isActive);
                const t = TINTS[s.key];
                return (
                  <>
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-2xl transition-colors ${on ? "shadow-[0_6px_14px_rgb(63_65_78/0.18)]" : ""}`}
                      style={on ? { background: t.on, color: t.ink } : undefined}
                    >
                      <Icon k={s.key} on={on} />
                    </span>
                    <span className={on ? "font-extrabold text-ink" : ""}>{s.label}</span>
                  </>
                );
              }}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
