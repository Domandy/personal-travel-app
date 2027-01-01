import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Memory } from "../../../shared/memories";
import type { ItineraryItem, TripDetail } from "../../../shared/types";
import { api } from "../../lib/api";
import { CloseButton, Sheet } from "../../components/Sheet";
import { PlanSelect } from "../../components/PlanSelect";
import { FormError } from "../../components/ui";
import { memoriesKey } from "./memoriesQueries";

/** Moves several memories to another day at once, and optionally onto a plan there. */
export function MoveMemories({
  trip,
  memories,
  plans,
  onClose,
  onMoved,
}: {
  trip: TripDetail;
  memories: Memory[];
  plans: ItineraryItem[];
  onClose: () => void;
  onMoved: () => void;
}) {
  const qc = useQueryClient();
  const [day, setDay] = useState(() => {
    const from = memories[0].day;
    // Strays usually land outside the trip, so start the picker on the trip itself.
    const outside = (trip.startDate && from < trip.startDate) || (trip.endDate && from > trip.endDate);
    return (outside && trip.startDate) || from;
  });
  const [itemId, setItemId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Without a plan chosen, anything already on the day is left as it is.
  const todo = memories.filter((m) => (itemId ? m.day !== day || m.itemId !== itemId : m.day !== day));

  async function save() {
    setBusy(true);
    setError(null);
    const results = await Promise.allSettled(todo.map((m) => api.updateMemory(trip.id, m.id, itemId ? { day, itemId } : { day })));
    await qc.invalidateQueries({ queryKey: memoriesKey(trip.id) });
    const failed = results.filter((r) => r.status === "rejected");
    if (!failed.length) return onMoved();
    const why = failed[0].reason instanceof Error ? failed[0].reason.message : "Something went wrong";
    setError(new Error(`${failed.length} of ${results.length} didn't move: ${why}`));
    setBusy(false);
  }

  return (
    <Sheet title="Change day" onClose={busy ? () => {} : onClose}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-xl font-extrabold">{memories.length === 1 ? "Move to another day" : `Move ${memories.length} to another day`}</h2>
          <CloseButton onClick={onClose} className={busy ? "pointer-events-none opacity-40" : ""} />
        </div>
        <label className="block">
          <span className="label mb-1.5 block">Day</span>
          <input
            type="date"
            required
            value={day}
            disabled={busy}
            onChange={(e) => {
              if (!e.target.value) return;
              setDay(e.target.value);
              setItemId(null);
            }}
            className="field font-mono"
          />
        </label>
        <label className="block">
          <span className="label mb-1.5 block">Attach to</span>
          <PlanSelect plans={plans} day={day} value={itemId} onChange={setItemId} />
        </label>
        <FormError error={error} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy || !todo.length}>
          {busy ? "Moving…" : "Move"}
        </button>
      </form>
    </Sheet>
  );
}
