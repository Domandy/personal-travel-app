import { Link } from "react-router";
import { tripColor } from "../../shared/palette";
import { pickScene } from "../../shared/scenes";
import type { TripWithRole } from "../../shared/types";
import { formatRange, tripCountdown, tripLength, tripPhase } from "../lib/dates";
import { TripScene, sceneLabel } from "./TripScene";

/** A trip as a colour-blocked card with its landscape scene on top. */
export function TripCard({ trip }: { trip: TripWithRole }) {
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  const nights = tripLength(trip.startDate, trip.endDate);
  const phase = tripPhase(trip.startDate, trip.endDate);
  const live = phase === "now";
  const c = tripColor(trip.color);
  const scene = pickScene(trip);
  return (
    <Link
      to={`/trips/${trip.id}`}
      className="group flex flex-col overflow-hidden rounded-[20px] p-1.5 shadow-[var(--hairline),var(--shadow-hard-sm)] transition-transform active:scale-[0.98]"
      style={{ background: c.band, color: c.ink }}
    >
      {/* Nested radii: card 20px = scene 14px + 6px padding. */}
      <div className="relative aspect-[16/10] overflow-hidden rounded-[14px]">
        <TripScene scene={scene} colors={c} label={sceneLabel(scene)} />
        {trip.role !== "owner" && (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-card/90 px-2.5 py-1 text-[0.6875rem] font-extrabold uppercase tracking-wider text-ink">
            {trip.role === "participant" ? "Invited" : "Following"}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col items-start gap-2 px-2.5 pb-2.5 pt-3">
        <div className="w-full min-w-0">
          <h3 className="truncate text-lg font-extrabold leading-tight">{trip.name}</h3>
          <p className="mt-0.5 truncate font-mono text-xs font-bold uppercase tracking-wider opacity-85">
            {trip.startDate ? formatRange(trip.startDate, trip.endDate) : trip.destination || "Dates to be decided"}
          </p>
        </div>
        {(phase === "upcoming" || live) && (countdown || nights) && (
          <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-card/85 px-2.5 py-1 font-mono text-xs font-extrabold text-ink">
            {live && <span className="h-2 w-2 animate-pulse rounded-full bg-tangerine" />}
            {countdown ?? `${nights} days`}
          </span>
        )}
      </div>
    </Link>
  );
}
