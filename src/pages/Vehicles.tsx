import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { POWERTRAIN_LABELS } from "../../shared/travel";
import { VEHICLE_KINDS, type Vehicle, type VehicleKind } from "../../shared/types";
import { api } from "../lib/api";
import { formatDayLong } from "../lib/dates";
import { EmptyState, ErrorState, Field, FormError, Loading } from "../components/ui";
import { TravelIcon } from "../components/TravelIcon";

const iconFor = (kind: VehicleKind): "bike" | "car" => (kind === "bike" ? "bike" : "car");

function VehicleForm({ initial, onSubmit, pending, error, submitLabel }: { initial?: Partial<Vehicle>; onSubmit: (v: Partial<Vehicle>) => void; pending: boolean; error: unknown; submitLabel: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<VehicleKind>(initial?.kind ?? "car");
  const [powertrain, setPowertrain] = useState(initial?.powertrain ?? "");
  const [rego, setRego] = useState(initial?.rego ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({ name, kind, powertrain: powertrain || null, rego, notes });
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Name">
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="The Model Y" required maxLength={80} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type">
          <select className="field" value={kind} onChange={(e) => setKind(e.target.value as VehicleKind)}>
            {(Object.keys(VEHICLE_KINDS) as VehicleKind[]).map((k) => (
              <option key={k} value={k}>{VEHICLE_KINDS[k]}</option>
            ))}
          </select>
        </Field>
        <Field label="Power">
          <select className="field" value={powertrain} onChange={(e) => setPowertrain(e.target.value)}>
            <option value="">{kind === "bike" ? "Pedal" : "—"}</option>
            {Object.entries(POWERTRAIN_LABELS).map(([v, l]) => (
              <option key={v} value={v}>{kind === "bike" && v === "ev" ? "E-bike" : l}</option>
            ))}
          </select>
        </Field>
      </div>
      {kind !== "bike" && (
        <Field label="Rego">
          <input className="field font-mono uppercase" value={rego} onChange={(e) => setRego(e.target.value)} maxLength={20} />
        </Field>
      )}
      <Field label="Notes">
        <textarea className="field min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} placeholder="Range, roof racks, tow bar…" />
      </Field>
      <FormError error={error} />
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Saving…" : submitLabel}</button>
    </form>
  );
}

export function Vehicles() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["vehicles"], queryFn: api.vehicles });
  const [adding, setAdding] = useState(false);
  const create = useMutation({
    mutationFn: api.createVehicle,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      qc.invalidateQueries({ queryKey: ["vehicles-for-trip"] });
      setAdding(false);
    },
  });
  return (
    <div className="space-y-6">
      <Link to="/profile" className="label">← You</Link>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="label">Across all your trips</p>
          <h1 className="font-display text-4xl">Vehicles</h1>
        </div>
        {!adding && <button className="btn btn-accent" onClick={() => setAdding(true)}>+ Add</button>}
      </div>
      {adding && (
        <section className="card p-5">
          <h2 className="mb-4 font-display text-2xl">New vehicle</h2>
          <VehicleForm onSubmit={(v) => create.mutate(v)} pending={create.isPending} error={create.error} submitLabel="Add vehicle" />
        </section>
      )}
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} />
      ) : list.data.length === 0 ? (
        !adding && <EmptyState title="No vehicles yet">Add your car, van or bikes, then pick them when you plan a drive or ride.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {list.data.map((v) => (
            <li key={v.id}>
              <Link to={`/vehicles/${v.id}`} className={`card flex items-center gap-4 p-4 ${v.archived ? "opacity-60" : ""}`}>
                <span className="grid h-11 w-11 place-items-center rounded-full border border-line bg-paper text-[#2F6F8F]">
                  <TravelIcon mode={iconFor(v.kind)} className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-xl">{v.name}</span>
                  <span className="block font-mono text-xs text-muted">
                    {[VEHICLE_KINDS[v.kind], v.powertrain && POWERTRAIN_LABELS[v.powertrain], v.rego].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <span className="text-muted">→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VehicleDetail() {
  const { vehicleId } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["vehicle", vehicleId], queryFn: () => api.vehicle(vehicleId!) });
  const [editing, setEditing] = useState(false);
  const update = useMutation({
    mutationFn: (v: Partial<Vehicle>) => api.updateVehicle(vehicleId!, v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["vehicle", vehicleId] });
      qc.invalidateQueries({ queryKey: ["vehicles"] });
      qc.invalidateQueries({ queryKey: ["vehicles-for-trip"] });
      setEditing(false);
    },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} />;
  const { vehicle: v, uses } = q.data;
  const totalKm = uses.reduce((sum, u) => sum + (Number(u.distanceKm) || 0), 0);
  const tripCount = new Set(uses.map((u) => u.tripId)).size;

  return (
    <div className="space-y-6">
      <Link to="/vehicles" className="label">← Vehicles</Link>
      <header className="card overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-5">
          <div>
            <p className="label">{[VEHICLE_KINDS[v.kind], v.powertrain && POWERTRAIN_LABELS[v.powertrain]].filter(Boolean).join(" · ")}</p>
            <h1 className="font-display text-4xl">{v.name}</h1>
            {v.rego && <p className="stamp mt-2 text-ink">{v.rego}</p>}
          </div>
          <TravelIcon mode={iconFor(v.kind)} className="h-10 w-10 text-[#2F6F8F]" />
        </div>
        <div className="perforation" />
        <div className="grid grid-cols-3 divide-x divide-dashed divide-rule text-center">
          {[
            ["Trips", tripCount],
            ["Legs", uses.length],
            ["Distance", `${Math.round(totalKm).toLocaleString()} km`],
          ].map(([label, value]) => (
            <div key={label} className="px-2 py-3">
              <p className="label">{label}</p>
              <p className="font-mono text-lg">{value}</p>
            </div>
          ))}
        </div>
      </header>

      {v.notes && !editing && <p className="whitespace-pre-wrap text-muted">{v.notes}</p>}

      <section className="space-y-3">
        <h2 className="label">Used on</h2>
        {uses.length === 0 ? (
          <EmptyState title="Not used yet">Pick this vehicle on a car or bike plan and it will show up here.</EmptyState>
        ) : (
          <ul className="card divide-y divide-dashed divide-rule">
            {uses.map((u) => (
              <li key={u.itemId}>
                <Link to={`/trips/${u.tripId}/day/${u.day}#${u.itemId}`} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{u.title}</span>
                    <span className="block font-mono text-xs text-muted">{u.tripName} · {formatDayLong(u.day)}</span>
                  </span>
                  {u.distanceKm != null && <span className="shrink-0 font-mono text-sm">{u.distanceKm} km</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing ? (
        <section className="card p-5">
          <h2 className="mb-4 font-display text-2xl">Edit vehicle</h2>
          <VehicleForm initial={v} onSubmit={(x) => update.mutate(x)} pending={update.isPending} error={update.error} submitLabel="Save" />
        </section>
      ) : (
        <div className="flex gap-2">
          <button className="btn" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn btn-ghost" onClick={() => update.mutate({ archived: !v.archived })}>
            {v.archived ? "Bring back" : "Retire vehicle"}
          </button>
        </div>
      )}
    </div>
  );
}
