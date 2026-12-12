import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { TRAVEL_MODES, TRAVEL_MODE_KEYS, activeFields, type DetailField, type TravelDetails, type TravelMode } from "../../shared/travel";
import { api } from "../lib/api";
import { TravelIcon } from "./TravelIcon";
import { Field } from "./ui";

export function ModePicker({ mode, onChange }: { mode: TravelMode; onChange: (m: TravelMode) => void }) {
  return (
    <fieldset>
      <legend className="label mb-2">
        How · <span className="text-ink">{TRAVEL_MODES[mode].label}</span>
      </legend>
      <div className="grid grid-cols-8 gap-0.5">
        {TRAVEL_MODE_KEYS.map((m) => (
          <button
            type="button"
            key={m}
            onClick={() => onChange(m)}
            aria-pressed={mode === m}
            aria-label={TRAVEL_MODES[m].label}
            title={TRAVEL_MODES[m].label}
            className={`grid h-11 place-items-center rounded-full transition-colors ${
              mode === m ? "bg-ink text-card" : "text-muted hover:bg-paper hover:text-ink"
            }`}
          >
            <TravelIcon mode={m} className="h-[22px] w-[22px]" />
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The "which car / which bike" picker: your own vehicles listed by name,
 * followed by hire and other options. Sets details.source and details.vehicleId together.
 */
function SourceSelect({ tripId, mode, field, details, setDetails }: { tripId: string; mode: TravelMode; field: DetailField; details: TravelDetails; setDetails: (d: TravelDetails) => void }) {
  const list = useQuery({ queryKey: ["vehicles-for-trip", tripId], queryFn: () => api.vehiclesForTrip(tripId) });
  const mine = (list.data ?? []).filter((v) => (mode === "bike" ? v.kind === "bike" : v.kind !== "bike"));
  const others = field.options!.filter((o) => o.value !== "own");
  const value = details.source === "own" && details.vehicleId ? `vehicle:${details.vehicleId}` : ((details.source as string) ?? "");
  const change = (v: string) => {
    const next = { ...details };
    delete next.vehicleId;
    if (v.startsWith("vehicle:")) {
      next.source = "own";
      next.vehicleId = v.slice(8);
      delete next.powertrain; // comes from the vehicle
    } else if (v) next.source = v;
    else delete next.source;
    setDetails(next);
  };
  return (
    <div className="space-y-1">
      <select className="field" value={value} onChange={(e) => change(e.target.value)}>
        <option value="">—</option>
        {mine.length > 0 && (
          <optgroup label={mode === "bike" ? "Our bikes" : "Our vehicles"}>
            {mine.map((v) => (
              <option key={v.id} value={`vehicle:${v.id}`}>
                {v.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label={mine.length ? "Or" : ""}>
          {others.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </optgroup>
      </select>
      <Link to="/vehicles" className="label hover:text-ink">
        {mine.length ? "Manage vehicles →" : `Add your ${mode === "bike" ? "bikes" : "vehicles"} →`}
      </Link>
    </div>
  );
}

function DetailInput({ field, value, onChange, tripId, mode }: { field: DetailField; value: unknown; onChange: (v: unknown) => void; tripId: string; mode: TravelMode }) {
  if (field.kind === "toggle")
    return (
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" className="h-5 w-5 accent-[var(--color-ink)]" checked={!!value} onChange={(e) => onChange(e.target.checked)} />
        <span>Yes</span>
      </label>
    );
  if (field.kind === "select")
    return (
      <select className="field" value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {field.options!.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    );
  if (field.kind === "number")
    return (
      <div className="relative">
        <input type="number" inputMode="decimal" min={0} max={field.max} step="any" className="field pr-10 font-mono" value={(value as number | string) ?? ""} onChange={(e) => onChange(e.target.value)} />
        {field.unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-sm text-muted">{field.unit}</span>}
      </div>
    );
  return <input className={`field ${field.mono ? "font-mono" : ""}`} value={(value as string) ?? ""} placeholder={field.placeholder} maxLength={200} onChange={(e) => onChange(e.target.value)} />;
}

export function TravelDetailsFields({
  tripId,
  mode,
  details,
  setDetails,
  fromPlace,
  setFromPlace,
  toPlace,
  setToPlace,
}: {
  tripId: string;
  mode: TravelMode;
  details: TravelDetails;
  setDetails: (d: TravelDetails) => void;
  fromPlace: string;
  setFromPlace: (v: string) => void;
  toPlace: string;
  setToPlace: (v: string) => void;
}) {
  const meta = TRAVEL_MODES[mode];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Field label={meta.fromLabel}>
          <input className="field" value={fromPlace} onChange={(e) => setFromPlace(e.target.value)} placeholder={meta.fromPlaceholder} maxLength={200} />
        </Field>
        <Field label={meta.toLabel}>
          <input className="field" value={toPlace} onChange={(e) => setToPlace(e.target.value)} placeholder={meta.toPlaceholder} maxLength={200} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-x-2 gap-y-4">
        {activeFields(mode, details).filter((f) => f.kind !== "vehicle").map((f) => (
          <div key={f.key} className={f.half && f.key !== "source" ? "" : "col-span-2"}>
            <Field label={f.label}>
              {f.key === "source" && (mode === "car" || mode === "bike") ? (
                <SourceSelect tripId={tripId} mode={mode} field={f} details={details} setDetails={setDetails} />
              ) : (
              <DetailInput
                field={f}
                tripId={tripId}
                mode={mode}
                value={details[f.key]}
                onChange={(v) => {
                  const next = { ...details };
                  if (v === "" || v === false || v == null) delete next[f.key];
                  else next[f.key] = v as string | number | boolean;
                  setDetails(next);
                }}
              />
              )}
            </Field>
          </div>
        ))}
      </div>
    </div>
  );
}
