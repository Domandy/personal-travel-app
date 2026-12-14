import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useOutletContext } from "react-router";
import type { TripDetail } from "../../../shared/types";
import { api } from "../../lib/api";
import { TripForm } from "../../components/TripForm";
import { FormError } from "../../components/ui";
import { PartsEditor } from "./PartsEditor";

export function Settings() {
  const trip = useOutletContext<TripDetail>();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState("");
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["trip", trip.id] });
    qc.invalidateQueries({ queryKey: ["trips"] });
  };
  const update = useMutation({ mutationFn: (v: Parameters<typeof api.updateTrip>[1]) => api.updateTrip(trip.id, v), onSuccess: refresh });
  const sharing = useMutation({ mutationFn: (on: boolean) => api.setSharing(trip.id, { followersSeeMemories: on }), onSuccess: refresh });
  const archive = useMutation({ mutationFn: () => api.archiveTrip(trip.id, !trip.archived), onSuccess: refresh });
  const del = useMutation({
    mutationFn: () => api.deleteTrip(trip.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["trips"] });
      navigate("/", { replace: true });
    },
  });

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="mb-4 font-display text-2xl">Trip details</h2>
        <TripForm initial={trip} submitLabel={update.isSuccess ? "Saved" : "Save changes"} onSubmit={(v) => update.mutate(v)} pending={update.isPending} error={update.error} />
      </section>
      <PartsEditor trip={trip} />
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">What followers see</h2>
        <p className="text-muted">Followers always see the itinerary overview: what's on, when and where. They don't see costs, bookings, notes, jobs, packing or people.</p>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            className="h-5 w-5 accent-[var(--color-ink)]"
            checked={sharing.isPending ? sharing.variables : trip.followersSeeMemories}
            disabled={sharing.isPending}
            onChange={(e) => sharing.mutate(e.target.checked)}
          />
          Let followers see memories (photos, videos and notes)
        </label>
        <FormError error={sharing.error} />
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="font-display text-2xl">{trip.archived ? "Unarchive" : "Archive"}</h2>
        <p className="text-muted">{trip.archived ? "Move this trip back into your main list." : "Tuck this trip away at the bottom of your list. Nothing is deleted."}</p>
        <button className="btn" onClick={() => archive.mutate()} disabled={archive.isPending}>
          {trip.archived ? "Unarchive trip" : "Archive trip"}
        </button>
        <FormError error={archive.error} />
      </section>
      <section className="card space-y-3 border-danger p-5 ">
        <h2 className="font-display text-2xl text-danger">Delete trip</h2>
        <p className="text-muted">This removes the trip and everything in it for everyone. It can't be undone. Type the trip name to confirm.</p>
        <input className="field" value={confirmDelete} onChange={(e) => setConfirmDelete(e.target.value)} placeholder={trip.name} />
        <button className="btn btn-danger" disabled={confirmDelete !== trip.name || del.isPending} onClick={() => del.mutate()}>
          Delete forever
        </button>
        <FormError error={del.error} />
      </section>
    </div>
  );
}
