import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { ITINERARY_TYPE_META, canEdit, type ItineraryInput, type ItineraryType, type TripWithRole } from "../../../shared/types";
import { api } from "../../lib/api";
import { todayIso } from "../../lib/dates";
import { ErrorState, Field, FormError, Loading } from "../../components/ui";
import { useItinerary } from "./itineraryQueries";

const TYPES = Object.keys(ITINERARY_TYPE_META) as ItineraryType[];

export function ItemEditor() {
  const trip = useOutletContext<TripWithRole>();
  const { itemId } = useParams();
  const items = useItinerary(trip.id);
  if (!canEdit(trip.role)) return <ErrorState error={new Error("Followers can view the itinerary but not change it.")} />;
  if (itemId && items.isPending) return <Loading />;
  const existing = itemId ? items.data?.find((i) => i.id === itemId) : undefined;
  if (itemId && !existing) return <ErrorState error={new Error("That plan doesn't exist any more.")} />;
  return <ItemForm trip={trip} existing={existing} key={existing?.id ?? "new"} />;
}

function ItemForm({ trip, existing }: { trip: TripWithRole; existing?: ItineraryInput & { id: string } }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const defaultDay = params.get("day") ?? trip.startDate ?? todayIso();

  const [type, setType] = useState<ItineraryType>(existing?.type ?? "activity");
  const [title, setTitle] = useState(existing?.title ?? "");
  const [day, setDay] = useState(existing?.day ?? defaultDay);
  const [startTime, setStartTime] = useState(existing?.startTime ?? "");
  const [endTime, setEndTime] = useState(existing?.endTime ?? "");
  const [endDay, setEndDay] = useState(existing?.endDay ?? "");
  const [showEndDay, setShowEndDay] = useState(!!existing?.endDay && existing.endDay !== existing.day);
  const [location, setLocation] = useState(existing?.location ?? "");
  const [url, setUrl] = useState(existing?.url ?? "");
  const [confirmation, setConfirmation] = useState(existing?.confirmation ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const done = (d: string) => {
    qc.invalidateQueries({ queryKey: ["itinerary", trip.id] });
    navigate(`/trips/${trip.id}/day/${d}`, { replace: true });
  };
  const save = useMutation({
    mutationFn: (input: Partial<ItineraryInput>) =>
      existing ? api.updateItem(trip.id, existing.id, input) : api.addItem(trip.id, input),
    onSuccess: (item) => done(item.day),
  });
  const del = useMutation({
    mutationFn: () => api.deleteItem(trip.id, existing!.id),
    onSuccess: () => done(existing!.day),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate({
      type,
      title,
      day,
      startTime,
      endTime,
      endDay: showEndDay ? endDay : "",
      location,
      url,
      confirmation,
      notes,
    });
  };

  return (
    <div className="space-y-4">
      <Link to={`/trips/${trip.id}/day/${existing?.day ?? defaultDay}`} className="label">
        ← Back to day
      </Link>
      <form onSubmit={submit} className="card space-y-5 p-5">
        <h2 className="font-display text-2xl">{existing ? "Edit plan" : "Add to itinerary"}</h2>

        <fieldset>
          <legend className="label mb-2">Type</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => setType(t)}
                aria-pressed={type === t}
                className={`min-h-10 rounded-full border-[1.5px] px-3.5 text-sm font-medium ${type === t ? "border-ink bg-ink text-card" : "border-ink/25"}`}
              >
                {ITINERARY_TYPE_META[t].label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label="What">
          <input className="field font-display text-lg" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === "travel" ? "Flight to Rome" : "Dinner at Da Enzo"} required maxLength={200} autoFocus={!existing} />
        </Field>

        <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-2">
          <Field label="Day">
            <input type="date" className="field px-2 font-mono text-sm" value={day} onChange={(e) => setDay(e.target.value)} required />
          </Field>
          <Field label="Start">
            <input type="time" className="field px-2 font-mono text-sm" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label="End">
            <input type="time" className="field px-2 font-mono text-sm" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
          </Field>
        </div>
        {showEndDay ? (
          <Field label="Finishes on" hint="For overnight flights, trains and the like.">
            <input type="date" className="field font-mono" value={endDay} min={day} onChange={(e) => setEndDay(e.target.value)} />
          </Field>
        ) : (
          <button type="button" className="label -mt-2 hover:text-ink" onClick={() => setShowEndDay(true)}>
            + Finishes on a later day
          </button>
        )}

        <Field label="Where">
          <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Address or place name" maxLength={300} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Booking ref">
            <input className="field font-mono" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder="ABC123" maxLength={100} />
          </Field>
          <Field label="Link">
            <input className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="booking.com/…" maxLength={2000} />
          </Field>
        </div>
        <Field label="Notes">
          <textarea className="field min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} placeholder="Gate, dress code, who's paying…" />
        </Field>

        <FormError error={save.error || del.error} />
        <button className="btn btn-primary w-full" disabled={save.isPending}>
          {save.isPending ? "Saving…" : existing ? "Save changes" : "Add to itinerary"}
        </button>
        {existing && (
          <div className="flex justify-center gap-2">
            {confirmDelete ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
                <button type="button" className="btn btn-danger" onClick={() => del.mutate()} disabled={del.isPending}>Delete plan</button>
              </>
            ) : (
              <button type="button" className="label hover:text-danger" onClick={() => setConfirmDelete(true)}>Delete this plan</button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
