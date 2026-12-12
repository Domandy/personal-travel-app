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

function VehicleSelect({ tripId, value, onChange, mode }: { tripId: string; value: string; onChange: (v: string) => void; mode: TravelMode }) {
  const list = useQuery({ queryKey: ["vehicles-for-trip", tripId], queryFn: () => api.vehiclesForTrip(tripId) });
  const options = (list.data ?? []).filter((v) => (mode === "bike" ? v.kind === "bike" : v.kind !== "bike"));
  return (
    <div className="space-y-1">
      <select className="field" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{list.isPending ? "Loading…" : options.length ? "Choose…" : "No vehicles yet"}</option>
        {options.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}
          </option>
        ))}
      </select>
      <Link to="/vehicles" className="label hover:text-ink">
        Manage vehicles →
      </Link>
    </div>
  );
}

function DetailInput({ field, value, onChange, tripId, mode }: { field: DetailField; value: unknown; onChange: (v: unknown) => void; tripId: string; mode: TravelMode }) {
  if (field.kind === "vehicle") return <VehicleSelect tripId={tripId} mode={mode} value={(value as string) ?? ""} onChange={onChange} />;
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
        {activeFields(mode, details).map((f) => (
          <div key={f.key} className={f.half ? "" : "col-span-2"}>
            <Field label={f.label}>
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
            </Field>
          </div>
        ))}
      </div>
    </div>
  );
}
