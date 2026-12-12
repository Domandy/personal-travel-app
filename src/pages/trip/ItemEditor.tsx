import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { ITINERARY_TYPE_META, canEdit, type ItineraryItem, type ItineraryType, type TripWithRole } from "../../../shared/types";
import { api, type ItemPayload } from "../../lib/api";
import { TRAVEL_MODES, type TravelDetails, type TravelMode } from "../../../shared/travel";
import { CURRENCIES, fromMinor } from "../../../shared/money";
import { ModePicker, TravelDetailsFields } from "../../components/TravelFields";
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

function ItemForm({ trip, existing }: { trip: TripWithRole; existing?: ItineraryItem }) {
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
  const [mode, setMode] = useState<TravelMode>(existing?.mode ?? "plane");
  const [details, setDetails] = useState<TravelDetails>(existing?.details ?? {});
  const [fromPlace, setFromPlace] = useState(existing?.fromPlace ?? "");
  const [toPlace, setToPlace] = useState(existing?.toPlace ?? "");
  const [cost, setCost] = useState(existing?.costMinor != null && existing.costCurrency ? String(fromMinor(existing.costMinor, existing.costCurrency)) : "");
  const [currency, setCurrency] = useState(existing?.costCurrency ?? localStorage.getItem("lastCurrency") ?? "AUD");
  const [paid, setPaid] = useState(existing?.paid ?? false);
  const isTravel = type === "travel";

  const done = (d: string) => {
    qc.invalidateQueries({ queryKey: ["itinerary", trip.id] });
    navigate(`/trips/${trip.id}/day/${d}`, { replace: true });
  };
  const save = useMutation({
    mutationFn: (input: ItemPayload) =>
      existing ? api.updateItem(trip.id, existing.id, input) : api.addItem(trip.id, input),
    onSuccess: (item) => done(item.day),
  });
  const del = useMutation({
    mutationFn: () => api.deleteItem(trip.id, existing!.id),
    onSuccess: () => done(existing!.day),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (cost) localStorage.setItem("lastCurrency", currency);
    const autoTitle = isTravel && !title.trim() ? [TRAVEL_MODES[mode].label, [fromPlace, toPlace].filter(Boolean).join(" → ")].filter(Boolean).join(" ") : title;
    save.mutate({
      type,
      title: autoTitle,
      mode: isTravel ? mode : null,
      details: isTravel ? details : null,
      fromPlace: isTravel ? fromPlace : "",
      toPlace: isTravel ? toPlace : "",
      cost: cost === "" ? null : cost,
      costCurrency: currency,
      paid,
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
                className={`min-h-10 rounded-full border px-3.5 text-sm font-medium ${type === t ? "border-ink bg-ink text-card" : "border-line"}`}
              >
                {ITINERARY_TYPE_META[t].label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label="What">
          <input className="field font-display text-lg" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isTravel ? "Optional, e.g. Flight to Rome" : "Dinner at Da Enzo"} required={!isTravel} maxLength={200} autoFocus={!existing && !isTravel} />
        </Field>
        {isTravel && (
          <>
            <ModePicker mode={mode} onChange={setMode} />
            <TravelDetailsFields tripId={trip.id} mode={mode} details={details} setDetails={setDetails} fromPlace={fromPlace} setFromPlace={setFromPlace} toPlace={toPlace} setToPlace={setToPlace} />
          </>
        )}

        <Field label="Day">
          <input type="date" className="field font-mono" value={day} onChange={(e) => setDay(e.target.value)} required />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={isTravel ? "Depart" : "Start"}>
            <input type="time" className="field min-w-0 font-mono" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          </Field>
          <Field label={isTravel ? "Arrive" : "End"}>
            <input type="time" className="field min-w-0 font-mono" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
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

        {!isTravel && (
        <Field label="Where">
          <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Address or place name" maxLength={300} />
        </Field>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Booking ref">
            <input className="field font-mono" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder="ABC123" maxLength={100} />
          </Field>
          <Field label="Link">
            <input className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="booking.com/…" maxLength={2000} />
          </Field>
        </div>
        <fieldset className="space-y-2 rounded-lg border border-line bg-paper/50 p-3">
          <legend className="label px-1">Cost</legend>
          <div className="flex gap-2">
            <input type="number" inputMode="decimal" min={0} step="any" className="field flex-1 font-mono" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="0.00" aria-label="Cost amount" />
            <select className="field w-24 font-mono" value={currency} onChange={(e) => setCurrency(e.target.value)} aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--color-ink)]" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
            Paid in advance
          </label>
        </fieldset>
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
