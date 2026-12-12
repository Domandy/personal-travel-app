import { Link, NavLink, Outlet, useLocation } from "react-router";
import { tripColor } from "../../../shared/palette";
import { pickScene } from "../../../shared/scenes";
import { canManage } from "../../../shared/types";
import { formatRange, tripCountdown } from "../../lib/dates";
import { TripScene, sceneLabel } from "../../components/TripScene";
import { ErrorState, Loading, RoleStamp } from "../../components/ui";
import { useTrip } from "./useTrip";

export function TripLayout() {
  const trip = useTrip();
  const { pathname } = useLocation();
  if (trip.isPending) return <Loading label="Opening trip" />;
  if (trip.isError)
    return (
      <ErrorState
        error={trip.error}
        action={
          <Link to="/" className="btn">
            Back to trips
          </Link>
        }
      />
    );
  const t = trip.data;
  const tabs = [
    { to: "", label: "Itinerary", end: true },
    { to: "packing", label: "Packing" },
    { to: "people", label: "People" },
    ...(canManage(t.role) ? [{ to: "settings", label: "Settings" }] : []),
  ];
  const countdown = tripCountdown(t.startDate, t.endDate);
  const c = tripColor(t.color);
  const scene = pickScene(t);

  return (
    <div className="space-y-5">
      <Link to="/" className="inline-flex min-h-11 items-center gap-1 font-bold">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m15 18-6-6 6-6" />
        </svg>
        All trips
      </Link>
      <header className="overflow-hidden rounded-2xl shadow-[var(--shadow-hard-sm)]" style={{ background: c.band, color: c.ink }}>
        <div className="aspect-[16/7] sm:aspect-[16/5]">
          <TripScene scene={scene} colors={c} label={sceneLabel(scene)} />
        </div>
        <div className="space-y-1 px-5 pb-4 pt-3">
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{t.name}</h1>
            <span className="mt-1.5 rounded-full bg-white/90 leading-none">
              <RoleStamp role={t.role} />
            </span>
          </div>
          <p className="font-mono text-sm font-semibold opacity-90">
            {[t.destination, t.startDate ? formatRange(t.startDate, t.endDate) : null].filter(Boolean).join(" · ") || "Dates to be decided"}
          </p>
          {(countdown || t.archived) && (
            <p className="flex flex-wrap gap-2 pt-1.5">
              {countdown && <span className="rounded-full bg-white/85 px-2.5 py-1 font-mono text-xs font-extrabold text-ink">{countdown}</span>}
              {t.archived && <span className="rounded-full bg-white/85 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-muted">Archived</span>}
            </p>
          )}
        </div>
      </header>

      <nav className="-mx-4 overflow-x-auto px-4" aria-label="Trip sections">
        <ul className="inline-flex gap-1 rounded-full bg-soft p-1">
          {tabs.map((tab) => (
            <li key={tab.label}>
              <NavLink
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-4 text-sm font-bold transition-colors ${
                    isActive || (tab.end && /\/(day|itinerary)\//.test(pathname)) ? "bg-ink text-white" : "text-muted hover:text-ink"
                  }`
                }
              >
                {tab.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <Outlet context={t} />
    </div>
  );
}
