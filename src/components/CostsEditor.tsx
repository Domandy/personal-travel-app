import { CURRENCIES } from "../../shared/money";
import { EXPENSE_CATEGORIES, type ExpenseCategory, type ExpenseInput } from "../../shared/types";

export type CostRow = ExpenseInput & { key: string };

const newKey = () => Math.random().toString(36).slice(2);

export function newCostRow(category: ExpenseCategory, currency: string): CostRow {
  return { key: newKey(), category, label: "", amount: "", currency, paid: false };
}

/** Quick-add chips suited to the kind of plan. */
function suggestions(isTravel: boolean, mode: string | null, powertrain: string | null): ExpenseCategory[] {
  if (isTravel && (mode === "car" || mode === "bus")) {
    const energy: ExpenseCategory[] = powertrain === "ev" ? ["charging"] : powertrain === "hybrid" ? ["fuel", "charging"] : ["fuel", "charging"];
    return ["booking", ...energy, "tolls", "parking", "other"];
  }
  return ["booking", "food", "parking", "other"];
}

export function CostsEditor({
  rows,
  setRows,
  isTravel,
  mode,
  powertrain,
}: {
  rows: CostRow[];
  setRows: (r: CostRow[]) => void;
  isTravel: boolean;
  mode: string | null;
  powertrain: string | null;
}) {
  const lastCurrency = rows[rows.length - 1]?.currency ?? localStorage.getItem("lastCurrency") ?? "AUD";
  const update = (key: string, patch: Partial<CostRow>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const add = (category: ExpenseCategory) => setRows([...rows, newCostRow(category, lastCurrency)]);

  return (
    <fieldset className="space-y-3 rounded-lg border border-line bg-paper/50 p-3">
      <legend className="label px-1">Costs</legend>
      {rows.map((r) => (
        <div key={r.key} className="space-y-2 rounded-md border border-line bg-card p-2.5">
          <div className="flex items-center gap-2">
            <select
              className="field min-h-9 w-[8.5rem] shrink-0 px-2 py-1 text-sm"
              value={r.category}
              onChange={(e) => update(r.key, { category: e.target.value as ExpenseCategory })}
              aria-label="Cost type"
            >
              {(Object.keys(EXPENSE_CATEGORIES) as ExpenseCategory[]).map((c) => (
                <option key={c} value={c}>
                  {EXPENSE_CATEGORIES[c]}
                </option>
              ))}
            </select>
            <input
              className="field min-h-9 min-w-0 flex-1 py-1 text-sm"
              value={r.label ?? ""}
              onChange={(e) => update(r.key, { label: e.target.value })}
              placeholder="Note"
              maxLength={80}
              aria-label="Cost note"
            />
            <button type="button" className="grid h-9 w-8 place-items-center text-muted hover:text-danger" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label="Remove cost">
              ×
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              className="field min-h-10 min-w-0 flex-1 font-mono"
              value={r.amount}
              onChange={(e) => update(r.key, { amount: e.target.value })}
              placeholder="0.00"
              aria-label="Amount"
            />
            <select className="field min-h-10 w-24 font-mono" value={r.currency} onChange={(e) => update(r.key, { currency: e.target.value })} aria-label="Currency">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <label className="flex min-h-10 shrink-0 items-center gap-1.5 text-sm">
              <input type="checkbox" className="h-5 w-5 accent-[var(--color-ink)]" checked={r.paid} onChange={(e) => update(r.key, { paid: e.target.checked })} />
              Paid
            </label>
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5">
        {suggestions(isTravel, mode, powertrain).map((c) => (
          <button
            type="button"
            key={c}
            onClick={() => add(c)}
            className="min-h-9 rounded-full border border-line px-3 font-mono text-[0.7rem] uppercase tracking-wider hover:border-line-strong"
          >
            + {EXPENSE_CATEGORIES[c].split(" /")[0]}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
