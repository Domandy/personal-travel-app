import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ITINERARY_TYPE_META, canEdit, type ItineraryItem, type ItineraryType, type TripDetail } from "../../../shared/types";
import { overlapsPart } from "../../../shared/parts";
import { api, uploadDocument, type ItemPayload } from "../../lib/api";
import { STAY_FIELDS, TRAVEL_MODES, type TravelDetails, type TravelMode } from "../../../shared/travel";
import { fromMinor, minorUnits } from "../../../shared/money";
import { CostsEditor, type CostRow } from "../../components/CostsEditor";
import { DocumentsEditor, documentRows } from "../../components/DocumentsEditor";
import { PlaceInput, type PlaceValue } from "../../components/PlaceInput";
import { townOf } from "../../../shared/places";
import { DetailInput, ModePicker, TravelDetailsFields } from "../../components/TravelFields";
import { addDays, daysBetween, todayIso } from "../../lib/dates";
import { ErrorState, Field, FormError, Loading } from "../../components/ui";
import { expenseTotals } from "../../components/ItineraryItemView";
import { useItinerary } from "./itineraryQueries";
import { PartPicker, usePartView } from "./parts";

const TYPES = Object.keys(ITINERARY_TYPE_META) as ItineraryType[];

export function ItemEditor() {
  const { trip, viewTrip } = usePartView();
  const { itemId } = useParams();
  const items = useItinerary(trip.id);
  if (!canEdit(trip.role)) return <ErrorState error={new Error("Followers can view the itinerary but not change it.")} />;
  if (itemId && items.isPending) return <Loading />;
  const existing = itemId ? items.data?.find((i) => i.id === itemId) : undefined;
  if (itemId && !existing) return <ErrorState error={new Error("That plan doesn't exist any more.")} />;
  return <ItemForm trip={trip} firstDay={viewTrip.startDate} existing={existing} key={existing?.id ?? "new"} />;
}

function ItemForm({ trip, firstDay, existing }: { trip: TripDetail; firstDay: string | null; existing?: ItineraryItem }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const defaultDay = params.get("day") ?? firstDay ?? todayIso();
  const [partIds, setPartIds] = useState<string[]>(existing?.partIds ?? []);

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
  const [from, setFrom] = useState<PlaceValue>({ text: existing?.fromPlace ?? "", lat: existing?.fromLat ?? null, lng: existing?.fromLng ?? null });
  const [to, setTo] = useState<PlaceValue>({ text: existing?.toPlace ?? "", lat: existing?.toLat ?? null, lng: existing?.toLng ?? null });
  const [stayDetails, setStayDetails] = useState<TravelDetails>(existing?.type === "stay" ? (existing.details ?? {}) : {});
  const [place, setPlace] = useState<PlaceValue>({
    text: existing?.location ?? "",
    lat: existing?.type === "stay" ? (existing.fromLat ?? null) : null,
    lng: existing?.type === "stay" ? (existing.fromLng ?? null) : null,
  });
  const [costs, setCosts] = useState<CostRow[]>(() =>
    (existing?.expenses ?? []).map((e) => ({
      key: e.id,
      category: e.category,
      label: e.label ?? "",
      amount: fromMinor(e.amountMinor, e.currency).toFixed(minorUnits(e.currency)),
      currency: e.currency,
      paid: e.paid,
    })),
  );
  const [documents, setDocuments] = useState(() => documentRows(existing?.documents ?? []));
  const [progress, setProgress] = useState<string | null>(null);
  // Set once the plan itself is saved, so retrying a failed upload doesn't add the plan twice.
  const savedItem = useRef(existing);
  const isTravel = type === "travel";
  const isStay = type === "stay";
  const checkOut = endDay && endDay > day ? endDay : addDays(day, 1);
  const nights = daysBetween(day, checkOut);
  const pickType = (t: ItineraryType) => {
    setType(t);
    if (t === "stay" && (!endDay || endDay <= day)) setEndDay(addDays(day, 1));
  };
  const vehiclePowertrain = existing?.vehicle?.id === details.vehicleId ? existing?.vehicle?.powertrain : null;

  const done = (d: string) => {
    qc.invalidateQueries({ queryKey: ["itinerary", trip.id] });
    navigate(`/trips/${trip.id}/day/${d}`, { replace: true });
  };
  /** Brings the plan's documents in line with the form. Safe to run again after a failure. */
  async function saveDocuments(item: ItineraryItem) {
    for (const d of item.documents) {
      const row = documents.find((r) => r.saved?.id === d.id);
      if (!row) await api.deleteDocument(d);
      else if (row.name.trim() !== d.name) await api.renameDocument(d, row.name);
    }
    const waiting = documents.filter((r) => !r.saved);
    const failed: string[] = [];
    let reason = "";
    for (const [i, row] of waiting.entries()) {
      const label = `Uploading ${waiting.length > 1 ? `${i + 1} of ${waiting.length}` : "document"}`;
      setProgress(`${label}…`);
      try {
        const saved = await uploadDocument(trip.id, item.id, row.name, row.file!, (f) => setProgress(`${label} · ${Math.round(f * 100)}%`));
        setDocuments((rows) => rows.map((r) => (r.key === row.key ? { ...r, saved } : r)));
      } catch (e) {
        failed.push(row.name);
        reason = (e as Error).message;
      }
    }
    if (failed.length) throw new Error(`The plan is saved, but ${failed.join(" and ")} didn't upload. ${reason.replace(/\.?$/, ".")} Save again to retry.`);
  }
  const save = useMutation({
    mutationFn: async (input: ItemPayload) => {
      const before = savedItem.current;
      const item = before ? await api.updateItem(trip.id, before.id, input) : await api.addItem(trip.id, input);
      savedItem.current = item;
      await saveDocuments(item);
      return item;
    },
    onSuccess: (item) => done(item.day),
    onError: () => {
      if (savedItem.current !== existing) qc.invalidateQueries({ queryKey: ["itinerary", trip.id] });
    },
    onSettled: () => setProgress(null),
  });
  const del = useMutation({
    mutationFn: (costs: "keep" | "delete") => api.deleteItem(trip.id, existing!.id, costs),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["costs", trip.id] });
      done(existing!.day);
    },
  });
  // Calling a plan off keeps it on the itinerary, crossed out, and keeps its costs.
  const setCancelled = useMutation({
    mutationFn: (cancelled: boolean) => api.updateItem(trip.id, existing!.id, { cancelled }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["costs", trip.id] });
      done(existing!.day);
    },
  });

  const hasCosts = !!existing && existing.expenses.length > 0;
  const busy = del.isPending || setCancelled.isPending;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const filled = costs.filter((c) => c.amount !== "");
    if (filled.length) localStorage.setItem("lastCurrency", filled[filled.length - 1].currency);
    const route = [townOf(from.text, from.town), townOf(to.text, to.town)].filter(Boolean).join(" to ");
    const autoTitle = isTravel && !title.trim() ? route || TRAVEL_MODES[mode].label : title;
    save.mutate({
      type,
      title: autoTitle,
      mode: isTravel ? mode : null,
      details: isTravel ? details : isStay ? stayDetails : null,
      fromPlace: isTravel ? from.text : "",
      toPlace: isTravel ? to.text : "",
      fromLat: isTravel ? from.lat : isStay ? place.lat : null,
      fromLng: isTravel ? from.lng : isStay ? place.lng : null,
      toLat: isTravel ? to.lat : null,
      toLng: isTravel ? to.lng : null,
      expenses: filled.map(({ category, label, amount, currency, paid }) => ({ category, label, amount, currency, paid })),
      day,
      startTime,
      endTime,
      endDay: isStay ? checkOut : showEndDay ? endDay : "",
      location: isStay ? place.text : location,
      url,
      confirmation,
      notes,
      ...(trip.parts.length ? { partIds } : {}),
    });
  };
  const planEnd = isStay ? checkOut : showEndDay && endDay ? endDay : day;
  // Travel times are local at each end, so arriving "earlier" can be right. Say so, in case it's really overnight.
  const arrivesEarlier = isTravel && planEnd === day && !!startTime && !!endTime && endTime < startTime;
  const byDate = trip.parts.filter((p) => overlapsPart(day, planEnd, p));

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
                onClick={() => pickType(t)}
                aria-pressed={type === t}
                className={`min-h-10 rounded-full border px-3.5 text-sm font-medium ${type === t ? "border-ink bg-ink text-card" : "border-line"}`}
              >
                {ITINERARY_TYPE_META[t].label}
              </button>
            ))}
          </div>
        </fieldset>

        <Field label={isStay ? "Place to stay" : "What"}>
          <input className="field font-display text-lg" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={isTravel ? "Optional, e.g. Flight to Rome" : isStay ? "Bright Porepunkah Holiday Park" : "Dinner at Da Enzo"} required={!isTravel} maxLength={200} autoFocus={!existing && !isTravel} />
        </Field>
        {isTravel && (
          <>
            <ModePicker mode={mode} onChange={setMode} />
            <TravelDetailsFields tripId={trip.id} mode={mode} details={details} setDetails={setDetails} from={from} setFrom={setFrom} to={to} setTo={setTo} />
          </>
        )}

        {isStay ? (
          <>
            <Field label="Address">
              <PlaceInput
                value={place}
                onChange={(v) => {
                  setPlace(v);
                  // Picking "Bright Porepunkah Holiday Park" from search fills in the name too.
                  if (v.name && !title.trim() && !/^\d/.test(v.name)) setTitle(v.name);
                }}
                placeholder="Search by name or address"
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Check-in">
                <input type="date" className="field min-w-0 font-mono" value={day} onChange={(e) => setDay(e.target.value)} required />
              </Field>
              <Field label="Check-out">
                <input type="date" className="field min-w-0 font-mono" value={checkOut} min={addDays(day, 1)} onChange={(e) => setEndDay(e.target.value)} required />
              </Field>
              <Field label="From">
                <input type="time" className="field min-w-0 font-mono" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </Field>
              <Field label="By">
                <input type="time" className="field min-w-0 font-mono" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </Field>
            </div>
            <p className="-mt-2 font-mono text-sm text-muted">
              {nights} {nights === 1 ? "night" : "nights"}
            </p>
            <div className="grid grid-cols-2 gap-x-2 gap-y-4">
              {STAY_FIELDS.map((f) => (
                <Field key={f.key} label={f.label}>
                  <DetailInput
                    field={f}
                    tripId={trip.id}
                    mode="other"
                    value={stayDetails[f.key]}
                    onChange={(v) => {
                      const next = { ...stayDetails };
                      if (v === "" || v === false || v == null) delete next[f.key];
                      else next[f.key] = v as string | number | boolean;
                      setStayDetails(next);
                    }}
                  />
                </Field>
              ))}
            </div>
          </>
        ) : (
          <>
          <Field label="Day">
            <input type="date" className="field font-mono" value={day} onChange={(e) => setDay(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label={isTravel ? "Depart (local time)" : "Start"}>
              <input type="time" className="field min-w-0 font-mono" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </Field>
            <Field label={isTravel ? "Arrive (local time)" : "End"}>
              <input type="time" className="field min-w-0 font-mono" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </Field>
          </div>
          {arrivesEarlier && (
            <p role="status" className="-mt-2 text-sm text-muted">
              Arrives earlier than it leaves, which is fine across time zones. If it arrives on another day, set that below.
            </p>
          )}
          {showEndDay ? (
            <Field label={isTravel ? "Arrives on" : "Finishes on"} hint={isTravel ? "The local date where you arrive." : undefined}>
              <input type="date" className="field font-mono" value={endDay} min={isTravel ? addDays(day, -1) : day} onChange={(e) => setEndDay(e.target.value)} />
            </Field>
          ) : (
            <button type="button" className="label -mt-2 hover:text-ink" onClick={() => setShowEndDay(true)}>
              {isTravel ? "+ Arrives on a different day" : "+ Finishes on a later day"}
            </button>
          )}

          {!isTravel && (
          <Field label="Where">
            <input className="field" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Address or place name" maxLength={300} />
          </Field>
          )}
          </>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Field label="Booking ref">
            <input className="field font-mono" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder="ABC123" maxLength={100} />
          </Field>
          <Field label="Link">
            <input className="field" inputMode="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="booking.com/…" maxLength={2000} />
          </Field>
        </div>
        <CostsEditor
          rows={costs}
          setRows={setCosts}
          isTravel={isTravel}
          mode={isTravel ? mode : null}
          powertrain={(details.powertrain as string) ?? vehiclePowertrain ?? null}
        />
        <DocumentsEditor rows={documents} setRows={setDocuments} disabled={save.isPending} />
        {trip.parts.length > 0 && (
          <div className="space-y-2">
            <p className="label">Part of the trip</p>
            <PartPicker parts={trip.parts} value={partIds} onChange={setPartIds} noneLabel="By date" label="Part of the trip" />
            <p className="text-sm text-muted">
              {partIds.length
                ? "Shows only in the parts you picked."
                : byDate.length
                  ? `Goes by its date, so it's in ${byDate.map((p) => p.name).join(" and ")}.`
                  : "Goes by its date. That date isn't in any part yet, so it only shows on the whole trip."}
            </p>
          </div>
        )}
        <Field label="Notes">
          <textarea className="field min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={5000} placeholder={isStay ? "Check-in instructions, wifi, gate code…" : "Gate, dress code, who's paying…"} />
        </Field>

        <FormError error={save.error || del.error || setCancelled.error} />
        <button className="btn btn-primary w-full" disabled={save.isPending}>
          {save.isPending ? (progress ?? "Saving…") : existing ? "Save changes" : "Add to itinerary"}
        </button>
        {existing && (
          <div className="space-y-2">
            {confirmDelete ? (
              <div className="space-y-2 rounded-2xl bg-soft p-3">
                <p className="text-sm font-bold">{hasCosts ? `This plan has ${expenseTotals(existing.expenses)} of costs. What should happen to them?` : "Remove this plan?"}</p>
                {existing.documents.length > 0 && (
                  <p className="text-sm">Deleting the plan also deletes its {existing.documents.length === 1 ? "document" : `${existing.documents.length} documents`}.</p>
                )}
                {hasCosts ? (
                  <>
                    {!existing.cancelled && (
                      <button type="button" className="btn w-full justify-start text-left" onClick={() => setCancelled.mutate(true)} disabled={busy}>
                        Mark as cancelled, keep the cost
                      </button>
                    )}
                    <button type="button" className="btn w-full justify-start text-left" onClick={() => del.mutate("keep")} disabled={busy}>
                      Delete the plan, keep the cost as an extra
                    </button>
                    <button type="button" className="btn btn-danger w-full justify-start text-left" onClick={() => del.mutate("delete")} disabled={busy}>
                      Delete the plan and its cost
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn btn-danger w-full" onClick={() => del.mutate("keep")} disabled={busy}>
                    Delete plan
                  </button>
                )}
                <button type="button" className="btn btn-ghost w-full" onClick={() => setConfirmDelete(false)}>Keep it</button>
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-1">
                {existing.cancelled ? (
                  <button type="button" className="label min-h-11 hover:text-ink" onClick={() => setCancelled.mutate(false)} disabled={busy}>Restore this plan</button>
                ) : (
                  <button type="button" className="label min-h-11 hover:text-ink" onClick={() => setCancelled.mutate(true)} disabled={busy}>Mark as cancelled</button>
                )}
                <button type="button" className="label min-h-11 hover:text-danger" onClick={() => setConfirmDelete(true)}>Delete this plan</button>
              </div>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
