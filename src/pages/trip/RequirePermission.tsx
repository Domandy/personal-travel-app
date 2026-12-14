import type { ReactNode } from "react";
import { Link, useOutletContext } from "react-router";
import type { TripDetail } from "../../../shared/types";
import { can, type Permission } from "../../../shared/permissions";
import { ErrorState } from "../../components/ui";

/** Shows a trip section only to people allowed to see it. The Worker enforces the same rule. */
export function RequirePermission({ need, children }: { need: Permission; children: ReactNode }) {
  const trip = useOutletContext<TripDetail>();
  if (can(trip, need)) return <>{children}</>;
  return (
    <ErrorState
      error={new Error("This part of the trip hasn't been shared with you.")}
      action={
        <Link to={`/trips/${trip.id}`} className="btn">
          Back to the itinerary
        </Link>
      }
    />
  );
}
