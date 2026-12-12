import { Link, NavLink, Outlet, useLocation } from "react-router";
import { canManage } from "../../../shared/types";
import { formatRange, tripCountdown } from "../../lib/dates";
import { tripHex } from "../../components/TripCard";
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

  return (
    <div className="space-y-6">
      <Link to="/" className="label">← All trips</Link>
      <header className="card overflow-hidden">
        <div className="h-3 border-b-[1.5px] border-ink" style={{ background: tripHex(t.color) }} />
        <div className="space-y-1 px-5 pb-4 pt-4">
          <div className="flex items-start justify-between gap-3">
            <p className="label">{t.destination || "Somewhere"}</p>
            <RoleStamp role={t.role} />
          </div>
          <h1 className="font-display text-4xl leading-tight">{t.name}</h1>
          {t.archived && <p className="stamp text-muted">Archived</p>}
        </div>
        <div className="perforation" />
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 font-mono text-sm">
          <span>{formatRange(t.startDate, t.endDate)}</span>
          {countdown && <span className="text-muted">{countdown}</span>}
        </div>
      </header>

      <nav className="-mx-4 overflow-x-auto px-4" aria-label="Trip sections">
        <ul className="flex gap-2">
          {tabs.map((tab) => (
            <li key={tab.label}>
              <NavLink
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `inline-flex min-h-10 items-center rounded-full border-[1.5px] px-4 text-sm font-medium transition-colors ${
                    isActive || (tab.end && /\/(day|itinerary)\//.test(pathname)) ? "border-ink bg-ink text-card" : "border-ink/25 hover:border-ink"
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
