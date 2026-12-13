import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { TRIP_COLORS, tripColorKey, type TripColor } from "../../../shared/palette";
import type { TripPart } from "../../../shared/parts";
import type { TripDetail } from "../../../shared/types";
import { api, type PartInput } from "../../lib/api";
import { addDays, formatRange } from "../../lib/dates";
import { Field, FormError } from "../../components/ui";
import { PartDot } from "./parts";

const COLOR_KEYS = Object.keys(TRIP_COLORS) as TripColor[];

/** Settings section for splitting a trip into parts, like "Christmas with family" then "Bike ride". */
export function PartsEditor({ trip }: { trip: TripDetail }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <section className="card space-y-4 p-5">
      <div>
        <h2 className="font-display text-2xl">Parts of the trip</h2>
        <p className="mt-1 text-muted">
          Split the trip into parts to view one at a time, tag packing for just one part, and invite people to only the parts they're on.
          Anything not tagged stays with the whole trip.
        </p>
      </div>
      {trip.parts.length > 0 && (
        <ul className="divide-y divide-dashed divide-rule">
          {trip.parts.map((p) =>
            editing === p.id ? (
              <li key={p.id} className="py-3">
                <PartForm trip={trip} part={p} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li key={p.id} className="flex items-center gap-3 py-2">
                <PartDot part={p} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{p.name}</span>
                  <span className="block font-mono text-sm tabular-nums text-muted">{formatRange(p.startDate, p.endDate)}</span>
                </span>
                <button className="label min-h-11 px-2 hover:text-ink" onClick={() => setEditing(p.id)}>
                  Edit
                </button>
              </li>
            ),
          )}
        </ul>
      )}
      {adding ? (
        <PartForm trip={trip} onDone={() => setAdding(false)} />
      ) : (
        <button className="btn" onClick={() => setAdding(true)}>
          + Add a part
        </button>
      )}
    </section>
  );
}

function PartForm({ trip, part, onDone }: { trip: TripDetail; part?: TripPart; onDone: () => void }) {
  const qc = useQueryClient();
  const last = trip.parts[trip.parts.length - 1];
  const start = part?.startDate ?? (last ? addDays(last.endDate, 1) : (trip.startDate ?? ""));
  const [name, setName] = useState(part?.name ?? "");
  const [startDate, setStartDate] = useState(start);
  const [endDate, setEndDate] = useState(part?.endDate ?? (trip.endDate && trip.endDate >= start ? trip.endDate : start));
  const [color, setColor] = useState<TripColor>(
    part ? tripColorKey(part.color) : COLOR_KEYS[trip.parts.length % COLOR_KEYS.length],
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["trip", trip.id] });
    qc.invalidateQueries({ queryKey: ["itinerary", trip.id] });
    qc.invalidateQueries({ queryKey: ["packing", trip.id] });
    qc.invalidateQueries({ queryKey: ["members", trip.id] });
    onDone();
  };
  const save = useMutation({
    mutationFn: (input: PartInput) => (part ? api.updatePart(trip.id, part.id, input) : api.addPart(trip.id, input)),
    onSuccess: refresh,
  });
  const del = useMutation({ mutationFn: () => api.deletePart(trip.id, part!.id), onSuccess: refresh });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({ name, startDate, endDate, color });
  };
  return (
    <form onSubmit={submit} className="space-y-4 rounded-2xl bg-paper p-4">
      <Field label="Name">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bike ride" maxLength={80} required autoFocus />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="From">
          <input type="date" className="field min-w-0 font-mono" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </Field>
        <Field label="To">
          <input type="date" className="field min-w-0 font-mono" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} required />
        </Field>
      </div>
      <fieldset>
        <legend className="label mb-2">Colour</legend>
        <div className="flex gap-2">
          {COLOR_KEYS.map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={color === k}
              aria-label={TRIP_COLORS[k].label}
              title={TRIP_COLORS[k].label}
              onClick={() => setColor(k)}
              className={`grid h-11 w-11 place-items-center rounded-full ${color === k ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""}`}
              style={{ background: TRIP_COLORS[k].hex }}
            />
          ))}
        </div>
      </fieldset>
      <FormError error={save.error || del.error} />
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" disabled={save.isPending}>
          {save.isPending ? "Saving…" : part ? "Save part" : "Add part"}
        </button>
        <button type="button" className="btn btn-ghost" onClick={onDone}>
          Cancel
        </button>
        {part && (
          <span className="ml-auto">
            {confirmDelete ? (
              <button type="button" className="btn btn-danger" onClick={() => del.mutate()} disabled={del.isPending}>
                Delete part
              </button>
            ) : (
              <button type="button" className="label min-h-11 hover:text-danger" onClick={() => setConfirmDelete(true)}>
                Delete
              </button>
            )}
          </span>
        )}
      </div>
      {confirmDelete && (
        <p className="text-sm text-muted">Plans and packing tagged only for this part go back to the whole trip. Nothing else is deleted.</p>
      )}
    </form>
  );
}
