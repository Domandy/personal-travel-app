import { useState, type FormEvent } from "react";
import { TRIP_COLORS, tripColorKey, type TripColor } from "../../shared/palette";
import { SCENES, isScene, pickScene, type Scene } from "../../shared/scenes";
import { TripScene } from "./TripScene";
import type { TripInput } from "../../shared/types";
import { Field, FormError } from "./ui";

const zones = (() => {
  try {
    return Intl.supportedValuesOf("timeZone");
  } catch {
    return [];
  }
})();

export function TripForm({
  initial,
  submitLabel,
  onSubmit,
  pending,
  error,
}: {
  initial?: Partial<TripInput>;
  submitLabel: string;
  onSubmit: (input: Partial<TripInput>) => void;
  pending?: boolean;
  error?: unknown;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  const [timeZone, setTimeZone] = useState(initial?.timeZone ?? "");
  const [color, setColor] = useState<TripColor>(tripColorKey(initial?.color));
  const [scene, setScene] = useState<Scene | "">(isScene(initial?.scene) ? initial.scene : "");
  const [notes, setNotes] = useState(initial?.notes ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ name, destination, startDate, endDate, timeZone, color, scene: scene || null, notes });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Trip name">
        <input className="field text-xl font-bold" value={name} onChange={(e) => setName(e.target.value)} placeholder="Summer in Sicily" required maxLength={120} autoFocus={!initial} />
      </Field>
      <Field label="Destination">
        <input className="field" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="Palermo, Italy" maxLength={200} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start">
          <input type="date" className="field font-mono" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label="End">
          <input type="date" className="field font-mono" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Destination time zone" hint="Used to show itinerary times in local time.">
        <input className="field font-mono" list="tz-list" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} placeholder="Europe/Rome" />
        <datalist id="tz-list">
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </Field>
      <fieldset>
        <legend className="label mb-2">Colour</legend>
        <div className="flex flex-wrap gap-3">
          {(Object.keys(TRIP_COLORS) as TripColor[]).map((key) => (
            <button
              type="button"
              key={key}
              onClick={() => setColor(key)}
              aria-label={TRIP_COLORS[key].label}
              aria-pressed={color === key}
              className={`h-11 w-11 rounded-full transition-transform ${color === key ? "scale-110 ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""}`}
              style={{ background: TRIP_COLORS[key].hex }}
            />
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label mb-2">Scene</legend>
        <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {(["", ...Object.keys(SCENES)] as (Scene | "")[]).map((key) => {
            const shown = key || pickScene({ destination, name, timeZone });
            const on = scene === key;
            return (
              <button
                type="button"
                key={key || "auto"}
                onClick={() => setScene(key)}
                aria-pressed={on}
                className={`overflow-hidden rounded-xl bg-card text-left shadow-[var(--shadow-hard-sm)] ${on ? "ring-2 ring-ink ring-offset-2 ring-offset-paper" : ""}`}
              >
                <span className="block aspect-[16/10]">
                  <TripScene scene={shown} colors={TRIP_COLORS[color]} />
                </span>
                <span className="block truncate px-2 py-1.5 text-xs font-bold">{key ? SCENES[key] : `Auto · ${SCENES[shown]}`}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-sm text-muted">Auto picks a landscape from the destination.</p>
      </fieldset>
      <Field label="Notes">
        <textarea className="field min-h-24" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Anything worth remembering" maxLength={5000} />
      </Field>
      <FormError error={error} />
      <button className="btn btn-primary w-full" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
