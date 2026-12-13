import { tripColor } from "../../../shared/palette";
import { pickScene } from "../../../shared/scenes";
import type { TripWithRole } from "../../../shared/types";
import { formatRange, tripCountdown } from "../../lib/dates";
import { TripScene, sceneLabel } from "../../components/TripScene";

/**
 * Wide screens only: once the trip banner scrolls away, a compact copy of it docks
 * in the left margin beside the content column (max-w-3xl) and stays put.
 */
export function TripDockCard({ trip, visible }: { trip: TripWithRole; visible: boolean }) {
  const c = tripColor(trip.color);
  const scene = pickScene(trip);
  const countdown = tripCountdown(trip.startDate, trip.endDate);
  return (
    <aside
      aria-hidden={!visible}
      inert={!visible}
      className={`fixed top-6 left-[max(1rem,calc(50%-24rem-15.5rem))] z-20 hidden w-56 transition-all duration-300 ease-out xl:block ${
        visible ? "translate-x-0 opacity-100" : "pointer-events-none -translate-y-3 opacity-0"
      }`}
    >
      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="block w-full overflow-hidden rounded-2xl text-left shadow-[var(--shadow-hard-sm)]"
        style={{ background: c.band, color: c.ink }}
        title="Back to top"
      >
        <div className="aspect-[16/9]">
          <TripScene scene={scene} colors={c} label={sceneLabel(scene)} />
        </div>
        <div className="space-y-1 px-4 pb-4 pt-3">
          <p className="text-xl font-extrabold leading-tight tracking-tight">{trip.name}</p>
          {trip.destination && <p className="text-sm font-semibold opacity-90">{trip.destination}</p>}
          <p className="font-mono text-sm font-semibold opacity-90">
            {trip.startDate ? formatRange(trip.startDate, trip.endDate) : "Dates to be decided"}
          </p>
          {(countdown || trip.archived) && (
            <p className="flex flex-wrap gap-2 pt-1.5">
              {countdown && <span className="rounded-full bg-white/85 px-2.5 py-1 font-mono text-xs font-extrabold text-ink">{countdown}</span>}
              {trip.archived && <span className="rounded-full bg-white/85 px-2.5 py-1 text-xs font-extrabold uppercase tracking-wider text-muted">Archived</span>}
            </p>
          )}
        </div>
      </button>
    </aside>
  );
}
