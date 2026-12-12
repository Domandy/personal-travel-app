import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../lib/api";
import { tripPhase } from "../lib/dates";
import { useMe } from "../lib/useMe";
import { TripCard } from "../components/TripCard";
import { EmptyState, ErrorState, Loading } from "../components/ui";
import type { TripWithRole } from "../../shared/types";

function Section({ title, trips }: { title: string; trips: TripWithRole[] }) {
  if (!trips.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="label">{title}</h2>
      {trips.map((t) => (
        <TripCard key={t.id} trip={t} />
      ))}
    </section>
  );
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

  return (
    <div className="space-y-10">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="label">{me.data?.name ? `Hello, ${me.data.name}` : "Your trips"}</p>
          <h1 className="font-display text-4xl leading-tight">Where to next?</h1>
        </div>
        {me.data?.canCreateTrips && (
          <Link to="/trips/new" className="btn btn-accent shrink-0">
            <span aria-hidden>+</span> New trip
          </Link>
        )}
      </div>

      {active.length === 0 && (
        <EmptyState title="No trips yet">
          {me.data?.canCreateTrips
            ? "Start one with the New trip button."
            : "When someone invites you to a trip, it will show up here."}
        </EmptyState>
      )}

      <Section title="Happening now" trips={byPhase(["now"])} />
      <Section title="Coming up" trips={byPhase(["upcoming"])} />
      <Section title="Dates to be decided" trips={byPhase(["undated"])} />
      <Section title="Past trips" trips={past} />
      {archived.length > 0 && (
        <details className="group">
          <summary className="label cursor-pointer list-none">
            <span className="group-open:hidden">▸</span>
            <span className="hidden group-open:inline">▾</span> Archived ({archived.length})
          </summary>
          <div className="mt-4 space-y-4 opacity-75">
            {archived.map((t) => (
              <TripCard key={t.id} trip={t} />
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
