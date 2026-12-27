import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CURRENCIES, formatMoney, fromMinor, minorUnits } from "../../../shared/money";
import { canEdit, EXPENSE_CATEGORIES, isExtraCost, type Cost, type ExpenseCategory } from "../../../shared/types";
import type { TripPart } from "../../../shared/parts";
import { api } from "../../lib/api";
import { formatDay } from "../../lib/dates";
import { EmptyState, ErrorState, Field, FormError, Loading } from "../../components/ui";
import { CloseButton, Sheet } from "../../components/Sheet";
import { expenseTotals } from "../../components/ItineraryItemView";
import { PartPicker, PartStamps, usePartView } from "./parts";

const label = (c: Cost) => c.label || EXPENSE_CATEGORIES[c.category];

function PaidStamp({ paid }: { paid: boolean }) {
  return <span className={`stamp ${paid ? "text-ok" : "text-warn"}`}>{paid ? "Paid" : "To pay"}</span>;
}

/** The trip's money: what's on the plan, and the extras that aren't. */
export function Costs() {
  const { trip } = usePartView();
  const qc = useQueryClient();
  const costs = useQuery({ queryKey: ["costs", trip.id], queryFn: () => api.costs(trip.id) });
  const [editing, setEditing] = useState<Cost | "new" | null>(null);
  const editable = canEdit(trip.role);

  if (costs.isPending) return <Loading label="Adding up the costs" />;
  if (costs.isError) return <ErrorState error={costs.error} />;

  const onPlan = costs.data.filter((c) => !isExtraCost(c)).sort((a, b) => a.item!.day.localeCompare(b.item!.day));
  const extras = costs.data.filter(isExtraCost).sort((a, b) => (a.incurredOn ?? a.item?.day ?? "9").localeCompare(b.incurredOn ?? b.item?.day ?? "9"));
  const unpaid = costs.data.filter((c) => !c.paid);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-butter p-5 text-[#4a3600]">
        <h2 className="font-display text-2xl">Costs</h2>
        {costs.data.length === 0 ? (
          <p className="mt-0.5 text-sm opacity-85">Add costs to your plans, or add an extra here for things that aren't on the plan.</p>
        ) : (
          <>
            <p className="label mt-3">Trip total</p>
            <p className="font-mono text-3xl font-extrabold tabular-nums">{expenseTotals(costs.data)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-white/70 px-3 py-2">
                <dt className="label">On the plan</dt>
                <dd className="font-mono font-bold tabular-nums">{onPlan.length ? expenseTotals(onPlan) : "–"}</dd>
              </div>
              <div className="rounded-xl bg-white/70 px-3 py-2">
                <dt className="label">Extra</dt>
                <dd className="font-mono font-bold tabular-nums">{extras.length ? expenseTotals(extras) : "–"}</dd>
              </div>
            </dl>
            {unpaid.length > 0 && <p className="mt-3 text-sm">Still to pay: <span className="font-mono font-bold">{expenseTotals(unpaid)}</span></p>}
          </>
        )}
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">Extra costs</h2>
          {editable && (
            <button type="button" className="btn btn-primary min-h-11" onClick={() => setEditing("new")}>
              + Add extra
            </button>
          )}
        </div>
        <p className="text-sm text-muted">Money spent that isn't part of the plan as it stands, like a non-refundable deposit for a stop you dropped.</p>
        {extras.length === 0 ? (
          <EmptyState title="No extra costs">When a stop is cancelled or removed and you keep its cost, it lands here.</EmptyState>
        ) : (
          <ul className="card divide-y divide-line">
            {extras.map((c) => (
              <li key={c.id}>
                <button type="button" disabled={!editable} onClick={() => setEditing(c)} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{label(c)}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
                      {c.item?.cancelled && <span className="stamp text-danger">Cancelled stop</span>}
                      {c.item && <span className="truncate">{c.item.title}</span>}
                      {(c.incurredOn || c.item) && <span className="font-mono">{formatDay(c.incurredOn ?? c.item!.day)}</span>}
                      <PartStamps partIds={c.partIds} parts={trip.parts} />
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono font-bold tabular-nums">{formatMoney(c.amountMinor, c.currency)}</span>
                    <PaidStamp paid={c.paid} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {onPlan.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-xl font-extrabold">On the plan</h2>
          <ul className="card divide-y divide-line">
            {onPlan.map((c) => (
              <li key={c.id}>
                <Link to={`/trips/${trip.id}/itinerary/${c.item!.id}`} className="flex min-h-14 items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.item!.title}</span>
                    <span className="block truncate text-sm text-muted">
                      {label(c)} · <span className="font-mono">{formatDay(c.item!.day)}</span>
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-mono font-bold tabular-nums">{formatMoney(c.amountMinor, c.currency)}</span>
                    <PaidStamp paid={c.paid} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && (
        <CostSheet
          tripId={trip.id}
          cost={editing === "new" ? null : editing}
          parts={trip.parts}
          onClose={() => setEditing(null)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ["costs", trip.id] });
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function CostSheet({
  tripId,
  cost,
  parts,
  onClose,
  onSaved,
}: {
  tripId: string;
  cost: Cost | null;
  parts: TripPart[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [category, setCategory] = useState<ExpenseCategory>(cost?.category ?? "other");
  const [note, setNote] = useState(cost?.label ?? "");
  const [amount, setAmount] = useState(cost ? fromMinor(cost.amountMinor, cost.currency).toFixed(minorUnits(cost.currency)) : "");
  const [currency, setCurrency] = useState(cost?.currency ?? localStorage.getItem("lastCurrency") ?? "AUD");
  const [paid, setPaid] = useState(cost?.paid ?? false);
  const [date, setDate] = useState(cost?.incurredOn ?? "");
  const [partIds, setPartIds] = useState<string[]>(cost?.partIds ?? []);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Costs tied to a plan (even a cancelled one) take their part from the plan.
  const tagged = !cost?.itemId;

  const save = useMutation({
    mutationFn: () => {
      const input = { category, label: note, amount, currency, paid, incurredOn: date || null, ...(tagged && parts.length ? { partIds } : {}) };
      return cost ? api.updateCost(tripId, cost.id, input) : api.addCost(tripId, input);
    },
    onSuccess: () => {
      localStorage.setItem("lastCurrency", currency);
      onSaved();
    },
  });
  const del = useMutation({ mutationFn: () => api.deleteCost(tripId, cost!.id), onSuccess: onSaved });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };

  return (
    <Sheet title={cost ? "Edit cost" : "Add an extra cost"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 pb-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl">{cost ? "Edit cost" : "Add an extra cost"}</h2>
          <CloseButton onClick={onClose} />
        </div>
        {cost?.item && (
          <p className="rounded-xl bg-soft px-3 py-2 text-sm">
            From <strong>{cost.item.title}</strong>
            {cost.item.cancelled ? ", which is cancelled." : "."}
          </p>
        )}
        <Field label="What for">
          <input className="field" value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="e.g. Cancellation fee, Everton campsite" />
        </Field>
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-2">
          <Field label="Amount">
            <input type="number" inputMode="decimal" min={0} step="any" required className="field font-mono" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" />
          </Field>
          <Field label="Currency">
            <select className="field font-mono" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Type">
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)}>
              {(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).map((c) => (
                <option key={c} value={c}>
                  {EXPENSE_CATEGORIES[c]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className="field font-mono" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="h-5 w-5 accent-[var(--color-ink)]" checked={paid} onChange={(e) => setPaid(e.target.checked)} />
          Paid
        </label>
        {tagged && parts.length > 0 && (
          <div>
            <p className="label mb-1.5">Which part of the trip</p>
            <PartPicker parts={parts} value={partIds} onChange={setPartIds} />
          </div>
        )}
        <FormError error={save.error || del.error} />
        <button className="btn btn-primary w-full" disabled={save.isPending}>
          {save.isPending ? "Saving…" : cost ? "Save changes" : "Add cost"}
        </button>
        {cost && (
          <div className="flex justify-center gap-2">
            {confirmDelete ? (
              <>
                <button type="button" className="btn btn-ghost" onClick={() => setConfirmDelete(false)}>Keep it</button>
                <button type="button" className="btn btn-danger" onClick={() => del.mutate()} disabled={del.isPending}>Delete cost</button>
              </>
            ) : (
              <button type="button" className="label hover:text-danger" onClick={() => setConfirmDelete(true)}>Delete this cost</button>
            )}
          </div>
        )}
      </form>
    </Sheet>
  );
}
