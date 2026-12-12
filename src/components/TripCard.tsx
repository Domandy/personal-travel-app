import { Link } from "react-router";
import { TRIP_COLORS, isTripColor } from "../../shared/palette";
import type { TripWithRole } from "../../shared/types";
import { formatRange, tripCountdown, tripLength, tripPhase } from "../lib/dates";
import { RoleStamp } from "./ui";

export const tripHex = (color: string) => (isTripColor(color) ? TRIP_COLORS[color].hex : TRIP_COLORS.sunset.hex);

/** A trip as a boarding-pass style ticket. */
export function TripCard({ trip }: { trip: TripWithRole }) {
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  const nights = tripLength(trip.startDate, trip.endDate);
  const live = tripPhase(trip.startDate, trip.endDate) === "now";
  return (
    <Link to={`/trips/${trip.id}`} className="card group block overflow-hidden transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none">
      <div className="flex">
        <div className="w-2.5 shrink-0 border-r-[1.5px] border-line" style={{ background: tripHex(trip.color) }} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
            <div className="min-w-0">
              <p className="label truncate">{trip.destination || "Somewhere"}</p>
              <h3 className="mt-0.5 truncate font-display text-2xl leading-tight">{trip.name}</h3>
            </div>
            <RoleStamp role={trip.role} />
          </div>
          <div className="perforation" />
          <div className="flex items-center justify-between gap-3 px-4 py-3 font-mono text-sm">
            <span>{formatRange(trip.startDate, trip.endDate)}</span>
            <span className="flex items-center gap-2 text-muted">
              {live && <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />}
              {countdown ?? (nights ? `${nights} days` : "")}
            </span>
          </div>
        </div>
      </div>
    </Link>
  );
}
