import { NavLink, useLocation } from "react-router";
import { tripColor } from "../../../shared/palette";
import { pickScene } from "../../../shared/scenes";
import { canManage, type TripWithRole } from "../../../shared/types";
import { formatRange, tripCountdown } from "../../lib/dates";
import { TripScene, sceneLabel } from "../../components/TripScene";
import { RoleStamp } from "../../components/ui";

const ICONS = {
  itinerary: "M3 6h4M3 12h4M3 18h4M10 6h11M10 12h11M10 18h7",
  packing: "M5 7h14a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a1 1 0 0 1 1-1zM9 7V4h6v3M9 11v6M15 11v6",
  people: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6",
  settings:
    "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
} as const;

/** Each section keeps its own palette colour, like the day tabs. Text colours keep ≥ 4.5:1 contrast. */
const TINTS = {
  itinerary: { bg: "#DDEFD9", on: "#7FB77E", ink: "#173D2A" },
  packing: { bg: "#FFF0B3", on: "#F5C45E", ink: "#4A3600" },
  people: { bg: "#FFE3CF", on: "#FFB27A", ink: "#5A2E10" },
  settings: { bg: "#E4DEFF", on: "#B4A9F0", ink: "#2E2560" },
} as const;

type Key = keyof typeof ICONS;

function Icon({ k, className = "h-[22px] w-[22px]" }: { k: Key; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[k]} />
    </svg>
  );
}

function useSections(trip: TripWithRole) {
  const { pathname } = useLocation();
  const base = `/trips/${trip.id}`;
  const list: { key: Key; to: string; label: string; end?: boolean }[] = [
    { key: "itinerary", to: base, label: "Itinerary", end: true },
    { key: "packing", to: `${base}/packing`, label: "Packing" },
    { key: "people", to: `${base}/people`, label: "People" },
    ...(canManage(trip.role) ? [{ key: "settings" as Key, to: `${base}/settings`, label: "Settings" }] : []),
  ];
  // Day pages and the plan editor belong to the itinerary.
  const active = (s: (typeof list)[number], isActive: boolean) => isActive || (!!s.end && /\/(day|itinerary)\//.test(pathname));
  return { list, active };
}

/** Phone: the trip's sections live in the bottom nav. */
export function TripBottomNav({ trip }: { trip: TripWithRole }) {
  const { list, active } = useSections(trip);
  return (
    <nav
      aria-label="Trip sections"
      className="fixed inset-x-0 bottom-0 z-40 bg-card/95 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 shadow-[0_-8px_30px_rgb(63_65_78/0.08)] backdrop-blur md:hidden"
    >
      <ul className="mx-auto flex max-w-md justify-around">
        {list.map((s) => (
          <li key={s.key}>
            <NavLink to={s.to} end={s.end} className="flex min-w-16 flex-col items-center gap-1 text-xs font-semibold text-muted">
              {({ isActive }) => {
                const on = active(s, isActive);
                const t = TINTS[s.key];
                return (
                  <>
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-2xl transition-colors ${on ? "shadow-[0_6px_14px_rgb(63_65_78/0.18)]" : ""}`}
                      style={on ? { background: t.on, color: t.ink } : undefined}
                    >
                      <Icon k={s.key} />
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

/** Desktop: the trip card on top, colour pills for the sections underneath. */
export function TripSidebar({ trip }: { trip: TripWithRole }) {
  const { list, active } = useSections(trip);
  const c = tripColor(trip.color);
  const scene = pickScene(trip);
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  return (
    <aside className="sticky top-4 space-y-4 self-start">
      <div className="overflow-hidden rounded-2xl shadow-[var(--shadow-hard-sm)]" style={{ background: c.band, color: c.ink }}>
        <div className="aspect-[16/9]">
          <TripScene scene={scene} colors={c} label={sceneLabel(scene)} />
        </div>
        <div className="space-y-1 px-4 pb-4 pt-3">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-2xl font-extrabold leading-tight tracking-tight">{trip.name}</h1>
            <span className="mt-1 shrink-0">
              <RoleStamp role={trip.role} />
            </span>
          </div>
          {trip.destination && <p className="text-sm font-semibold opacity-90">{trip.destination}</p>}
          <p className="font-mono text-sm font-semibold opacity-90">{trip.startDate ? formatRange(trip.startDate, trip.endDate) : "Dates to be decided"}</p>
          {(countdown || trip.archived) && (
            <p className="flex flex-wrap gap-2 pt-1.5">
              {countdown && <span className="rounded-full bg-white/85 px-2.5 py-1 font-mono text-xs font-extrabold text-ink">{countdown}</span>}
              {trip.archived && <span className="rounded-full bg-white/85 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-muted">Archived</span>}
            </p>
          )}
        </div>
      </div>
      <nav aria-label="Trip sections">
        <ul className="space-y-2">
          {list.map((s) => (
            <li key={s.key}>
              <NavLink to={s.to} end={s.end}>
                {({ isActive }) => {
                  const on = active(s, isActive);
                  const t = TINTS[s.key];
                  return (
                    <span
                      className={`flex min-h-14 items-center gap-3 rounded-2xl px-4 font-extrabold transition-all ${on ? "translate-x-2 shadow-[var(--shadow-hard-sm)]" : "hover:translate-x-1"}`}
                      style={{ background: on ? t.on : t.bg, color: t.ink }}
                    >
                      <Icon k={s.key} />
                      {s.label}
                    </span>
                  );
                }}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
}
