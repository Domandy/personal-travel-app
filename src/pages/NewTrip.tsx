import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { api } from "../lib/api";
import { TripForm } from "../components/TripForm";

export function NewTrip() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: api.createTrip,
    onSuccess: (trip) => {
      qc.invalidateQueries({ queryKey: ["trips"] });
      navigate(`/trips/${trip.id}`, { replace: true });
    },
  });
  return (
    <div className="space-y-6">
      <Link to="/" className="label">← All trips</Link>
      <h1 className="font-display text-4xl">New trip</h1>
      <div className="card p-5">
        <TripForm submitLabel="Create trip" onSubmit={(v) => create.mutate(v)} pending={create.isPending} error={create.error} />
      </div>
    </div>
  );
}
