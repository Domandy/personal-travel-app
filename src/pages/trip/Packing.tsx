import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { PACKING_CATEGORIES, type PackingCategory, type PackingItem, type PackingList, type TripDetail } from "../../../shared/types";
import type { TripPart } from "../../../shared/parts";
import { api } from "../../lib/api";
import { useMe } from "../../lib/useMe";
import { EmptyState, ErrorState, FormError, Loading } from "../../components/ui";
import { FilterChip, FilterGroup, FilterMenu } from "../../components/FilterMenu";
import { PartPicker, PartStamps, usePartView } from "./parts";

const CATEGORY_KEYS = Object.keys(PACKING_CATEGORIES) as PackingCategory[];

interface Filters {
  toBuy: boolean;
  hidePacked: boolean;
  categories: PackingCategory[];
}
const NO_FILTERS: Filters = { toBuy: false, hidePacked: false, categories: [] };

function applyFilters(items: PackingItem[], f: Filters) {
  return items.filter(
    (i) => (!f.toBuy || i.toBuy) && (!f.hidePacked || !i.packed) && (!f.categories.length || f.categories.includes(i.category)),
  );
}
const filterCount = (f: Filters) => Number(f.toBuy) + Number(f.hidePacked) + (f.categories.length ? 1 : 0);

function listLabel(list: PackingList, me: string) {
  if (list.ownerEmail === null) return "Shared";
  if (list.ownerEmail === me) return "Mine";
  return list.ownerName || list.ownerEmail.split("@")[0];
}

export function Packing() {
  const { trip, part, taggedInView } = usePartView();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const lists = useQuery({ queryKey: ["packing", trip.id], queryFn: () => api.packing(trip.id) });
  // Kept here so filters stay put when switching between lists.
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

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
          <div className="inline-flex rounded-full bg-soft p-1" role="tablist">
            {lists.data.map((l) => {
              const inView = taggedInView(l.items);
              const packed = inView.filter((i) => i.packed).length;
              const active = l.id === current.id;
              return (
                <button
                  key={l.id}
                  role="tab"
                  aria-selected={active}
                  onClick={() => setParams({ list: l.id }, { replace: true })}
                  className={`min-h-11 whitespace-nowrap rounded-full px-4 text-sm font-bold ${active ? "bg-ink text-white" : "text-muted"}`}
                >
                  {listLabel(l, email)}
                  {inView.length > 0 && <span className={`ml-1.5 font-mono text-xs ${active ? "text-white/75" : "text-muted"}`}>{packed}/{inView.length}</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <ListView
        key={current.id}
        trip={trip}
        list={current}
        me={email}
        part={part}
        items={taggedInView(current.items)}
        filters={filters}
        setFilters={setFilters}
      />
    </div>
  );
}

function ListView({
  trip,
  list,
  me,
  part,
  items: inView,
  filters,
  setFilters,
}: {
  trip: TripDetail;
  list: PackingList;
  me: string;
  part: TripPart | null;
  items: PackingItem[];
  filters: Filters;
  setFilters: (f: Filters) => void;
}) {
  const qc = useQueryClient();
  const key = ["packing", trip.id];

  // Optimistic updates so ticking things off feels instant.
  const patchLocal = (fn: (items: PackingItem[]) => PackingItem[]) =>
    qc.setQueryData<PackingList[]>(key, (old) => old?.map((l) => (l.id === list.id ? { ...l, items: fn(l.items) } : l)));

  // Packing something means you've got it, so it no longer needs buying.
  const packChange = (item: PackingItem) => (!item.packed && item.toBuy ? { packed: true, toBuy: false } : { packed: !item.packed });
  const toggle = useMutation({
    mutationFn: (item: PackingItem) => api.updatePackingItem(trip.id, item.id, packChange(item)),
    onMutate: (item) => {
      const change = packChange(item);
      patchLocal((items) => items.map((i) => (i.id === item.id ? { ...i, ...change } : i)));
    },
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const flagBuy = useMutation({
    mutationFn: (item: PackingItem) => api.updatePackingItem(trip.id, item.id, { toBuy: !item.toBuy }),
    onMutate: (item) => patchLocal((items) => items.map((i) => (i.id === item.id ? { ...i, toBuy: !i.toBuy } : i))),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: (item: PackingItem) => api.deletePackingItem(trip.id, item.id),
    onMutate: (item) => patchLocal((items) => items.filter((i) => i.id !== item.id)),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const setParts = useMutation({
    mutationFn: ({ item, partIds }: { item: PackingItem; partIds: string[] }) => api.updatePackingItem(trip.id, item.id, { partIds }),
    onMutate: ({ item, partIds }) => patchLocal((items) => items.map((i) => (i.id === item.id ? { ...i, partIds } : i))),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const [tagging, setTagging] = useState<string | null>(null);
  const unpack = useMutation({
    mutationFn: () => api.unpackAll(trip.id, list.id),
    onMutate: () => patchLocal((items) => items.map((i) => ({ ...i, packed: false }))),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const total = inView.length;
  const packed = inView.filter((i) => i.packed).length;
  const pct = total ? Math.round((packed / total) * 100) : 0;
  const isShared = list.ownerEmail === null;
  const isMine = list.ownerEmail === me;
  const toBuy = inView.filter((i) => i.toBuy).length;
  const shown = applyFilters(inView, filters);
  const activeFilters = filterCount(filters);
  const toggleCategory = (c: PackingCategory) =>
    setFilters({ ...filters, categories: filters.categories.includes(c) ? filters.categories.filter((x) => x !== c) : [...filters.categories, c] });
  const hasParts = trip.parts.length > 0;

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-butter p-5 pr-28 text-[#4a3600]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl">
            {isShared ? "Shared list" : isMine ? "My list" : `${list.ownerName || list.ownerEmail}'s list`}
          </h2>
          <span className="font-mono text-sm font-extrabold">{total ? `${packed} / ${total}` : ""}</span>
        </div>
        <p className="mt-0.5 text-sm opacity-85">
          {part
            ? `What's needed for ${part.name}: things for the whole trip plus things tagged for this part.`
            : isShared
            ? "Things for the whole group, like the first aid kit or the car charger."
            : isMine
              ? "Only you and the trip owners can see this."
              : "Personal list. You can see it because you own this trip."}
        </p>
        {total > 0 && (
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/75" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-leaf transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        )}
        {pct === 100 && total > 0 && <p className="stamp mt-3 text-ok">All packed</p>}
        {toBuy > 0 && (
          <button
            type="button"
            onClick={() => setFilters({ ...filters, toBuy: true })}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold underline decoration-2 underline-offset-4"
          >
            <CartIcon /> {toBuy} still to buy
          </button>
        )}
        <svg viewBox="0 0 120 100" className="absolute -right-2 bottom-0 h-24 w-28" aria-hidden>
          <circle cx="86" cy="26" r="16" fill="#FFF8DC" />
          <rect x="28" y="30" width="56" height="58" rx="12" fill="#FF9F5A" />
          <rect x="46" y="18" width="20" height="14" rx="5" fill="none" stroke="#E9814B" strokeWidth="5" />
          <path d="M42 30v58M70 30v58" stroke="#FFC08F" strokeWidth="5" />
          <circle cx="40" cy="92" r="5" fill="#3F414E" />
          <circle cx="72" cy="92" r="5" fill="#3F414E" />
          <path d="M84 48 l14 6-4 10-14-6z" fill="#7FB77E" />
        </svg>
      </section>

      {list.canEdit && <AddItem key={part?.id ?? "all"} trip={trip} list={list} part={part} />}

      {total === 0 ? (
        <EmptyState title="Nothing on this list yet">{list.canEdit ? "Add the first thing above." : "Nothing has been added yet."}</EmptyState>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted">
              {activeFilters ? `Showing ${shown.length} of ${total}` : `${total} ${total === 1 ? "item" : "items"}`}
            </p>
            <div className="flex items-center gap-1">
              {list.canEdit && packed > 0 && (
                <button className="label min-h-11 px-2 hover:text-ink" onClick={() => unpack.mutate()}>
                  Unpack all
                </button>
              )}
              <FilterMenu label="Filter packing list" active={activeFilters} onClear={() => setFilters(NO_FILTERS)}>
                <FilterGroup title="Show">
                  <FilterChip pressed={filters.toBuy} onClick={() => setFilters({ ...filters, toBuy: !filters.toBuy })}>
                    To buy{toBuy > 0 && <span className="ml-1 font-mono opacity-75">{toBuy}</span>}
                  </FilterChip>
                  <FilterChip pressed={filters.hidePacked} onClick={() => setFilters({ ...filters, hidePacked: !filters.hidePacked })}>
                    Not packed
                  </FilterChip>
                </FilterGroup>
                <FilterGroup title="Category">
                  {CATEGORY_KEYS.filter((c) => inView.some((i) => i.category === c)).map((c) => (
                    <FilterChip key={c} pressed={filters.categories.includes(c)} onClick={() => toggleCategory(c)}>
                      {PACKING_CATEGORIES[c]}
                    </FilterChip>
                  ))}
                </FilterGroup>
              </FilterMenu>
            </div>
          </div>
          {shown.length === 0 && (
            <EmptyState title="Nothing matches">
              <button className="underline underline-offset-4" onClick={() => setFilters(NO_FILTERS)}>
                Clear filters
              </button>{" "}
              to see everything on this list.
            </EmptyState>
          )}
          {CATEGORY_KEYS.map((cat) => {
            const items = shown.filter((i) => i.category === cat);
            if (!items.length) return null;
            return (
              <section key={cat}>
                <h3 className="label mb-2">{PACKING_CATEGORIES[cat]}</h3>
                <ul className="card divide-y divide-rule">
                  {items.map((item) => (
                    <li key={item.id} className="px-3">
                    <div className="flex items-center gap-3">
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
                          data-on={item.packed} className="tick peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2"
                        >
                          {item.packed && (
                            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          )}
                        </span>
                        <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                          <span className={item.packed ? "text-muted line-through" : ""}>{item.name}</span>
                          {item.toBuy && <span className="stamp text-accent-ink">To buy</span>}
                          <PartStamps partIds={item.partIds} parts={trip.parts} hide={part?.id} />
                        </span>
                        {item.quantity > 1 && <span className="font-mono text-sm text-muted">×{item.quantity}</span>}
                      </label>
                      {list.canEdit && (
                        <button
                          aria-label={item.toBuy ? `${item.name}: bought, clear to buy` : `Flag ${item.name} to buy`}
                          aria-pressed={item.toBuy}
                          title={item.toBuy ? "Bought it" : "Need to buy this"}
                          onClick={() => flagBuy.mutate(item)}
                          className={`grid h-11 w-9 place-items-center ${item.toBuy ? "text-accent-ink" : "text-muted hover:text-ink"}`}
                        >
                          <CartIcon filled={item.toBuy} />
                        </button>
                      )}
                      {list.canEdit && hasParts && (
                        <button
                          aria-label={`Parts for ${item.name}`}
                          aria-expanded={tagging === item.id}
                          title="Which parts is this for?"
                          onClick={() => setTagging(tagging === item.id ? null : item.id)}
                          className={`grid h-11 w-9 place-items-center ${tagging === item.id ? "text-ink" : "text-muted hover:text-ink"}`}
                        >
                          <TagIcon />
                        </button>
                      )}
                      {list.canEdit && (
                        <button aria-label={`Remove ${item.name}`} onClick={() => remove.mutate(item)} className="grid h-11 w-10 place-items-center text-muted hover:text-danger">
                          ×
                        </button>
                      )}
                    </div>
                    {tagging === item.id && (
                      <div className="pb-3 pl-9">
                        <PartPicker parts={trip.parts} value={item.partIds} onChange={(partIds) => setParts.mutate({ item, partIds })} label={`Parts for ${item.name}`} />
                      </div>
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

function AddItem({ trip, list, part }: { trip: TripDetail; list: PackingList; part: TripPart | null }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  // New things go with the part in view; leave it empty for the whole trip.
  const [partIds, setPartIds] = useState<string[]>(part ? [part.id] : []);
  const [qty, setQty] = useState(1);
  const [toBuy, setToBuy] = useState(false);
  const [category, setCategory] = useState<PackingCategory>(() => (localStorage.getItem("packing:lastCategory") as PackingCategory) || "clothes");
  const add = useMutation({
    mutationFn: () => api.addPackingItem(trip.id, list.id, { name, category, quantity: qty, toBuy, partIds }),
    onSuccess: (item) => {
      qc.setQueryData<PackingList[]>(["packing", trip.id], (old) => old?.map((l) => (l.id === list.id ? { ...l, items: [...l.items, item] } : l)));
      setName("");
      setQty(1);
      setToBuy(false);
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
        <button
          type="button"
          aria-pressed={toBuy}
          aria-label="Need to buy"
          title="Need to buy"
          onClick={() => setToBuy((b) => !b)}
          className={`grid w-12 shrink-0 place-items-center rounded-[14px] ${toBuy ? "bg-peach text-accent-ink shadow-[inset_0_0_0_2px_var(--color-tangerine)]" : "bg-card text-muted shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
        >
          <CartIcon filled={toBuy} />
        </button>
        <button className="btn btn-primary w-12 rounded-[14px] px-0" disabled={add.isPending || !name.trim()} aria-label="Add item">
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
            className={`min-h-10 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${category === c ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
          >
            {PACKING_CATEGORIES[c]}
          </button>
        ))}
      </div>
      {trip.parts.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="label shrink-0">For</span>
          <div className="-mr-4 overflow-x-auto pr-4">
            <PartPicker parts={trip.parts} value={partIds} onChange={setPartIds} />
          </div>
        </div>
      )}
      <FormError error={add.error} />
    </form>
  );
}

function TagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </svg>
  );
}

function CartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 4h2.2l2.3 11h10.8l2-8H6.4" fill={filled ? "currentColor" : "none"} fillOpacity={filled ? 0.22 : 0} />
      <circle cx="9.5" cy="19.5" r="1.5" />
      <circle cx="17" cy="19.5" r="1.5" />
    </svg>
  );
}
