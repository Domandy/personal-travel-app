import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useOutletContext, useSearchParams } from "react-router";
import { PACKING_CATEGORIES, type PackingCategory, type PackingItem, type PackingList, type TripWithRole } from "../../../shared/types";
import { api } from "../../lib/api";
import { useMe } from "../../lib/useMe";
import { EmptyState, ErrorState, FormError, Loading } from "../../components/ui";

const CATEGORY_KEYS = Object.keys(PACKING_CATEGORIES) as PackingCategory[];

function listLabel(list: PackingList, me: string) {
  if (list.ownerEmail === null) return "Shared";
  if (list.ownerEmail === me) return "Mine";
  return list.ownerName || list.ownerEmail.split("@")[0];
}

export function Packing() {
  const trip = useOutletContext<TripWithRole>();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const lists = useQuery({ queryKey: ["packing", trip.id], queryFn: () => api.packing(trip.id) });

  if (lists.isPending) return <Loading label="Loading packing lists" />;
  if (lists.isError) return <ErrorState error={lists.error} />;

  const email = me.data?.email ?? "";
  const wanted = params.get("list");
  const current =
    lists.data.find((l) => l.id === wanted) ?? lists.data.find((l) => l.ownerEmail === email) ?? lists.data[0];

  return (
    <div className="space-y-5">
      {lists.data.length > 1 && (
        <div className="-mx-4 overflow-x-auto px-4">
          <div className="inline-flex rounded-full border-[1.5px] border-ink bg-card p-1 shadow-[var(--shadow-hard-sm)]" role="tablist">
            {lists.data.map((l) => {
              const packed = l.items.filter((i) => i.packed).length;
              const active = l.id === current.id;
              return (
                <button
                  key={l.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setParams({ list: l.id }, { replace: true })}
                  className={`min-h-9 whitespace-nowrap rounded-full px-4 text-sm font-medium ${active ? "bg-ink text-card" : ""}`}
                >
                  {listLabel(l, email)}
                  {l.items.length > 0 && <span className={`ml-1.5 font-mono text-xs ${active ? "text-card/70" : "text-muted"}`}>{packed}/{l.items.length}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <ListView key={current.id} trip={trip} list={current} me={email} />
    </div>
  );
}

function ListView({ trip, list, me }: { trip: TripWithRole; list: PackingList; me: string }) {
  const qc = useQueryClient();
  const [hidePacked, setHidePacked] = useState(false);
  const key = ["packing", trip.id];

  // Optimistic updates so ticking things off feels instant.
  const patchLocal = (fn: (items: PackingItem[]) => PackingItem[]) =>
    qc.setQueryData<PackingList[]>(key, (old) => old?.map((l) => (l.id === list.id ? { ...l, items: fn(l.items) } : l)));

  const toggle = useMutation({
    mutationFn: (item: PackingItem) => api.updatePackingItem(trip.id, item.id, { packed: !item.packed }),
    onMutate: (item) => patchLocal((items) => items.map((i) => (i.id === item.id ? { ...i, packed: !i.packed } : i))),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: (item: PackingItem) => api.deletePackingItem(trip.id, item.id),
    onMutate: (item) => patchLocal((items) => items.filter((i) => i.id !== item.id)),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const unpack = useMutation({
    mutationFn: () => api.unpackAll(trip.id, list.id),
    onMutate: () => patchLocal((items) => items.map((i) => ({ ...i, packed: false }))),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const total = list.items.length;
  const packed = list.items.filter((i) => i.packed).length;
  const pct = total ? Math.round((packed / total) * 100) : 0;
  const isShared = list.ownerEmail === null;
  const isMine = list.ownerEmail === me;
  const shown = hidePacked ? list.items.filter((i) => !i.packed) : list.items;

  return (
    <div className="space-y-5">
      <section className="card p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl">
            {isShared ? "Shared list" : isMine ? "My list" : `${list.ownerName || list.ownerEmail}'s list`}
          </h2>
          <span className="font-mono text-sm">{total ? `${packed} / ${total} packed` : ""}</span>
        </div>
        <p className="mt-0.5 text-sm text-muted">
          {isShared
            ? "Things for the whole group, like the first aid kit or the car charger."
            : isMine
              ? "Only you and the trip owners can see this."
              : "Personal list. You can see it because you own this trip."}
        </p>
        {total > 0 && (
          <div className="mt-3 h-3 overflow-hidden rounded-full border-[1.5px] border-ink bg-paper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        )}
        {pct === 100 && total > 0 && <p className="stamp mt-3 text-ok">All packed</p>}
      </section>

      {list.canEdit && <AddItem trip={trip} list={list} />}

      {total === 0 ? (
        <EmptyState title="Nothing on this list yet">{list.canEdit ? "Add the first thing above." : "Nothing has been added yet."}</EmptyState>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-ink)]" checked={hidePacked} onChange={(e) => setHidePacked(e.target.checked)} />
              Hide packed
            </label>
            {list.canEdit && packed > 0 && (
              <button className="label hover:text-ink" onClick={() => unpack.mutate()}>
                Unpack all
              </button>
            )}
          </div>
          {CATEGORY_KEYS.map((cat) => {
            const items = shown.filter((i) => i.category === cat);
            if (!items.length) return null;
            return (
              <section key={cat}>
                <h3 className="label mb-2">{PACKING_CATEGORIES[cat]}</h3>
                <ul className="card divide-y divide-dashed divide-rule">
                  {items.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 px-3">
                      <label className="flex min-h-12 flex-1 cursor-pointer items-center gap-3 py-2">
                        <input
                          type="checkbox"
                          checked={item.packed}
                          disabled={!list.canEdit}
                          onChange={() => toggle.mutate(item)}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className={`grid h-6 w-6 shrink-0 place-items-center rounded-[5px] border-[1.5px] border-ink transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-accent ${item.packed ? "bg-ink text-card" : "bg-card"}`}
                        >
                          {item.packed && "✓"}
                        </span>
                        <span className={`flex-1 ${item.packed ? "text-muted line-through decoration-accent decoration-2" : ""}`}>{item.name}</span>
                        {item.quantity > 1 && <span className="font-mono text-sm text-muted">×{item.quantity}</span>}
                      </label>
                      {list.canEdit && (
                        <button aria-label={`Remove ${item.name}`} onClick={() => remove.mutate(item)} className="grid h-10 w-8 place-items-center text-muted hover:text-danger">
                          ×
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

function AddItem({ trip, list }: { trip: TripWithRole; list: PackingList }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [qty, setQty] = useState(1);
  const [category, setCategory] = useState<PackingCategory>(() => (localStorage.getItem("packing:lastCategory") as PackingCategory) || "clothes");
  const add = useMutation({
    mutationFn: () => api.addPackingItem(trip.id, list.id, { name, category, quantity: qty }),
    onSuccess: (item) => {
      qc.setQueryData<PackingList[]>(["packing", trip.id], (old) => old?.map((l) => (l.id === list.id ? { ...l, items: [...l.items, item] } : l)));
      setName("");
      setQty(1);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) add.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input className="field flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add an item…" maxLength={120} aria-label="Item name" />
        <input type="number" min={1} max={99} className="field w-16 px-2 text-center font-mono" value={qty} onChange={(e) => setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} aria-label="Quantity" />
        <button className="btn btn-primary px-4" disabled={add.isPending || !name.trim()} aria-label="Add item">
          +
        </button>
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {CATEGORY_KEYS.map((c) => (
          <button
            type="button"
            key={c}
            onClick={() => {
              setCategory(c);
              localStorage.setItem("packing:lastCategory", c);
            }}
            aria-pressed={category === c}
            className={`min-h-8 whitespace-nowrap rounded-full border-[1.5px] px-3 font-mono text-[0.7rem] uppercase tracking-wider ${category === c ? "border-ink bg-ink text-card" : "border-ink/25"}`}
          >
            {PACKING_CATEGORIES[c]}
          </button>
        ))}
      </div>
      <FormError error={add.error} />
    </form>
  );
}
