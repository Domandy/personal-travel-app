import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../lib/api";
import { daysBetween, todayIso, tripPhase } from "../lib/dates";
import { useMe } from "../lib/useMe";
import { TripCard } from "../components/TripCard";
import { EmptyState, ErrorState, Loading } from "../components/ui";
import type { TripWithRole } from "../../shared/types";

function Section({ title, trips }: { title: string; trips: TripWithRole[] }) {
  if (!trips.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-extrabold">{title}</h2>
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3">
        {trips.map((t) => (
          <TripCard key={t.id} trip={t} />
        ))}
      </div>
    </section>
  );
}

function greeting(hour = new Date().getHours()) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function Home() {
  const me = useMe();
  const trips = useQuery({ queryKey: ["trips"], queryFn: api.trips });

  if (trips.isPending) return <Loading label="Finding your trips" />;
  if (trips.isError) return <ErrorState error={trips.error} />;

  const active = trips.data.filter((t) => !t.archived);
  const byPhase = (p: string[]) => active.filter((t) => p.includes(tripPhase(t.startDate, t.endDate)));
  const past = byPhase(["past"]).reverse();
  const archived = trips.data.filter((t) => t.archived);
  const now = byPhase(["now"])[0];
  const next = byPhase(["upcoming"])[0];
  const firstName = me.data?.name?.split(" ")[0];

  let sub = "Where to next?";
  if (now) sub = `You're in ${now.name}. Enjoy it!`;
  else if (next?.startDate) {
    const n = daysBetween(todayIso(), next.startDate);
    sub = n === 1 ? `${next.name} starts tomorrow` : `${n} sleeps until ${next.name}`;
  }

  return (
    <div className="space-y-8">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] font-extrabold leading-tight tracking-tight">
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-muted">{sub}</p>
        </div>
        {me.data?.canCreateTrips && (
          <Link to="/trips/new" className="btn btn-primary shrink-0 rounded-2xl" aria-label="New trip">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
            <span className="hidden sm:inline">New trip</span>
          </Link>
        )}
      </div>

      {active.length === 0 && (
        <EmptyState title="No trips yet">
          {me.data?.canCreateTrips
            ? "Start one with the + button."
            : "When someone invites you to a trip, it will show up here."}
        </EmptyState>
      )}

      <Section title="Happening now" trips={byPhase(["now"])} />
      <Section title="Coming up" trips={byPhase(["upcoming"])} />
      <Section title="Dates to be decided" trips={byPhase(["undated"])} />
      <Section title="Past trips" trips={past} />
      {archived.length > 0 && (
        <details className="group">
          <summary className="label flex min-h-11 cursor-pointer list-none items-center gap-1">
            <span className="group-open:hidden">▸</span>
            <span className="hidden group-open:inline">▾</span> Archived ({archived.length})
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3.5 opacity-75 sm:grid-cols-3">
            {archived.map((t) => (
              <TripCard key={t.id} trip={t} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
