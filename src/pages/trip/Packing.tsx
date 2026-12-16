import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import {
  categoryKey,
  type PackingCategory,
  type PackingItem,
  type PackingList,
  type TripDetail,
} from "../../../shared/types";
import type { TripPart } from "../../../shared/parts";
import { api, type PackingCategoryChoice } from "../../lib/api";
import { useMe } from "../../lib/useMe";
import {
  EmptyState,
  ErrorState,
  FormError,
  Loading,
} from "../../components/ui";
import {
  FilterChip,
  FilterGroup,
  FilterMenu,
} from "../../components/FilterMenu";
import { CloseButton, Sheet } from "../../components/Sheet";
import { PartPicker, PartStamps, usePartView } from "./parts";
import { ArrangeList } from "./PackingArrange";
import { groupItems } from "./packingGroups";

/** Filter key for items with no category. Real categories use categoryKey(name), so filters carry across lists. */
const NO_CATEGORY = "";

interface Filters {
  toBuy: boolean;
  hidePacked: boolean;
  categories: string[];
}
const NO_FILTERS: Filters = { toBuy: false, hidePacked: false, categories: [] };

function listLabel(list: PackingList, me: string) {
  if (list.ownerEmail === null) return "Shared";
  if (list.ownerEmail === me) return "Mine";
  return list.ownerName || list.ownerEmail.split("@")[0];
}

export function Packing() {
  const { trip, part, taggedInView } = usePartView();
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const lists = useQuery({
    queryKey: ["packing", trip.id],
    queryFn: () => api.packing(trip.id),
  });
  // Kept here so filters stay put when switching between lists.
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);

  if (lists.isPending) return <Loading label="Loading packing lists" />;
  if (lists.isError) return <ErrorState error={lists.error} />;

  const email = me.data?.email ?? "";
  const wanted = params.get("list");
  const current =
    lists.data.find((l) => l.id === wanted) ??
    lists.data.find((l) => l.ownerEmail === email) ??
    lists.data[0];
  // Category names from every list, offered when making a new one.
  const suggestions = [
    ...new Map(
      lists.data
        .flatMap((l) => l.categories)
        .map((c) => [categoryKey(c.name), c.name]),
    ).values(),
  ];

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
                  {inView.length > 0 && (
                    <span
                      className={`ml-1.5 font-mono text-xs ${active ? "text-white/75" : "text-muted"}`}
                    >
                      {packed}/{inView.length}
                    </span>
                  )}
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
        suggestions={suggestions}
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
  suggestions,
}: {
  trip: TripDetail;
  list: PackingList;
  me: string;
  part: TripPart | null;
  items: PackingItem[];
  filters: Filters;
  setFilters: (f: Filters) => void;
  suggestions: string[];
}) {
  const qc = useQueryClient();
  const key = ["packing", trip.id];
  const [editing, setEditing] = useState<PackingItem | null>(null);
  const [arranging, setArranging] = useState(false);

  // Optimistic updates so ticking things off feels instant.
  const patchLocal = (fn: (items: PackingItem[]) => PackingItem[]) =>
    qc.setQueryData<PackingList[]>(key, (old) =>
      old?.map((l) => (l.id === list.id ? { ...l, items: fn(l.items) } : l)),
    );

  // Packing something means you've got it, so it no longer needs buying.
  const packChange = (item: PackingItem) =>
    !item.packed && item.toBuy
      ? { packed: true, toBuy: false }
      : { packed: !item.packed };
  const toggle = useMutation({
    mutationFn: (item: PackingItem) =>
      api.updatePackingItem(trip.id, item.id, packChange(item)),
    onMutate: (item) => {
      const change = packChange(item);
      patchLocal((items) =>
        items.map((i) => (i.id === item.id ? { ...i, ...change } : i)),
      );
    },
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const flagBuy = useMutation({
    mutationFn: (item: PackingItem) =>
      api.updatePackingItem(trip.id, item.id, { toBuy: !item.toBuy }),
    onMutate: (item) =>
      patchLocal((items) =>
        items.map((i) => (i.id === item.id ? { ...i, toBuy: !i.toBuy } : i)),
      ),
    onError: () => qc.invalidateQueries({ queryKey: key }),
  });
  const unpack = useMutation({
    mutationFn: () => api.unpackAll(trip.id, list.id),
    onMutate: () =>
      patchLocal((items) => items.map((i) => ({ ...i, packed: false }))),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });

  const total = inView.length;
  const packed = inView.filter((i) => i.packed).length;
  const pct = total ? Math.round((packed / total) * 100) : 0;
  const isShared = list.ownerEmail === null;
  const isMine = list.ownerEmail === me;
  const toBuy = inView.filter((i) => i.toBuy).length;

  // Category filters are by name, so only the ones this list has count.
  const groups = groupItems(list, inView);
  const keyOf = (g: { id: string | null; name: string }) =>
    g.id ? categoryKey(g.name) : NO_CATEGORY;
  const present = groups.map(keyOf);
  const pickedCats = filters.categories.filter((c) => present.includes(c));
  const activeFilters =
    Number(filters.toBuy) +
    Number(filters.hidePacked) +
    (pickedCats.length ? 1 : 0);
  const matches = (i: PackingItem) =>
    (!filters.toBuy || i.toBuy) && (!filters.hidePacked || !i.packed);
  const shownGroups = groups
    .filter((g) => !pickedCats.length || pickedCats.includes(keyOf(g)))
    .map((g) => ({ ...g, items: g.items.filter(matches) }))
    .filter((g) => g.items.length);
  const shown = shownGroups.reduce((n, g) => n + g.items.length, 0);
  const toggleCategory = (c: string) =>
    setFilters({
      ...filters,
      categories: pickedCats.includes(c)
        ? pickedCats.filter((x) => x !== c)
        : [...pickedCats, c],
    });

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-2xl bg-butter p-5 pr-28 text-[#4a3600]">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl">
            {isShared
              ? "Shared list"
              : isMine
                ? "My list"
                : `${list.ownerName || list.ownerEmail}'s list`}
          </h2>
          <span className="font-mono text-sm font-extrabold">
            {total ? `${packed} / ${total}` : ""}
          </span>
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
          <div
            className="mt-3 h-2.5 overflow-hidden rounded-full bg-white/75"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-leaf transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        {pct === 100 && total > 0 && (
          <p className="stamp mt-3 text-ok">All packed</p>
        )}
        {toBuy > 0 && (
          <button
            type="button"
            onClick={() => setFilters({ ...filters, toBuy: true })}
            className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold underline decoration-2 underline-offset-4"
          >
            <CartIcon /> {toBuy} still to buy
          </button>
        )}
        <svg
          viewBox="0 0 120 100"
          className="absolute -right-2 bottom-0 h-24 w-28"
          aria-hidden
        >
          <circle cx="86" cy="26" r="16" fill="#FFF8DC" />
          <rect x="28" y="30" width="56" height="58" rx="12" fill="#FF9F5A" />
          <rect
            x="46"
            y="18"
            width="20"
            height="14"
            rx="5"
            fill="none"
            stroke="#E9814B"
            strokeWidth="5"
          />
          <path d="M42 30v58M70 30v58" stroke="#FFC08F" strokeWidth="5" />
          <circle cx="40" cy="92" r="5" fill="#3F414E" />
          <circle cx="72" cy="92" r="5" fill="#3F414E" />
          <path d="M84 48 l14 6-4 10-14-6z" fill="#7FB77E" />
        </svg>
      </section>

      {arranging ? (
        <ArrangeList
          trip={trip}
          list={list}
          items={inView}
          onDone={() => setArranging(false)}
        />
      ) : (
        <>
          {list.canEdit && (
            <AddItem
              key={part?.id ?? "all"}
              trip={trip}
              list={list}
              part={part}
              suggestions={suggestions}
            />
          )}

          {total === 0 ? (
            <EmptyState title="Nothing on this list yet">
              {list.canEdit
                ? "Add the first thing above."
                : "Nothing has been added yet."}
            </EmptyState>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  {activeFilters
                    ? `Showing ${shown} of ${total}`
                    : `${total} ${total === 1 ? "item" : "items"}`}
                </p>
                <div className="flex items-center gap-1">
                  {list.canEdit && packed > 0 && (
                    <button
                      className="label min-h-11 px-2 hover:text-ink"
                      onClick={() => unpack.mutate()}
                    >
                      Unpack all
                    </button>
                  )}
                  {list.canEdit && (
                    <button
                      className="label inline-flex min-h-11 items-center gap-1 px-2 hover:text-ink"
                      onClick={() => setArranging(true)}
                      title="Reorder items, move them between categories, rename or delete categories"
                    >
                      <ArrangeIcon /> Arrange
                    </button>
                  )}
                  <FilterMenu
                    label="Filter packing list"
                    active={activeFilters}
                    onClear={() => setFilters(NO_FILTERS)}
                  >
                    <FilterGroup title="Show">
                      <FilterChip
                        pressed={filters.toBuy}
                        onClick={() =>
                          setFilters({ ...filters, toBuy: !filters.toBuy })
                        }
                      >
                        To buy
                        {toBuy > 0 && (
                          <span className="ml-1 font-mono opacity-75">
                            {toBuy}
                          </span>
                        )}
                      </FilterChip>
                      <FilterChip
                        pressed={filters.hidePacked}
                        onClick={() =>
                          setFilters({
                            ...filters,
                            hidePacked: !filters.hidePacked,
                          })
                        }
                      >
                        Not packed
                      </FilterChip>
                    </FilterGroup>
                    {groups.length > 1 && (
                      <FilterGroup title="Category">
                        {groups.map((g) => (
                          <FilterChip
                            key={g.id ?? "none"}
                            pressed={pickedCats.includes(keyOf(g))}
                            onClick={() => toggleCategory(keyOf(g))}
                          >
                            {g.name}
                          </FilterChip>
                        ))}
                      </FilterGroup>
                    )}
                  </FilterMenu>
                </div>
              </div>
              {shown === 0 && (
                <EmptyState title="Nothing matches">
                  <button
                    className="underline underline-offset-4"
                    onClick={() => setFilters(NO_FILTERS)}
                  >
                    Clear filters
                  </button>{" "}
                  to see everything on this list.
                </EmptyState>
              )}
              {shownGroups.map((g) => (
                <section key={g.id ?? "none"}>
                  <h3 className="label mb-2">{g.name}</h3>
                  <ul className="card divide-y divide-rule">
                    {g.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-2 px-3"
                      >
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
                            data-on={item.packed}
                            className="tick peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={3}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="m5 12 5 5 9-10" />
                            </svg>
                          </span>
                          <span className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className={
                                item.packed ? "text-muted line-through" : ""
                              }
                            >
                              {item.name}
                            </span>
                            {item.toBuy && (
                              <span className="stamp text-accent-ink">
                                To buy
                              </span>
                            )}
                            <PartStamps
                              partIds={item.partIds}
                              parts={trip.parts}
                              hide={part?.id}
                            />
                          </span>
                          {item.quantity > 1 && (
                            <span className="font-mono text-sm text-muted">
                              ×{item.quantity}
                            </span>
                          )}
                        </label>
                        {list.canEdit && (
                          <button
                            aria-label={
                              item.toBuy
                                ? `${item.name}: bought, clear to buy`
                                : `Flag ${item.name} to buy`
                            }
                            aria-pressed={item.toBuy}
                            title={
                              item.toBuy ? "Bought it" : "Need to buy this"
                            }
                            onClick={() => flagBuy.mutate(item)}
                            className={`grid h-11 w-10 place-items-center ${item.toBuy ? "text-accent-ink" : "text-muted hover:text-ink"}`}
                          >
                            <CartIcon filled={item.toBuy} />
                          </button>
                        )}
                        {list.canEdit && (
                          <button
                            aria-label={`Edit ${item.name}`}
                            title="Edit, move or remove"
                            onClick={() => setEditing(item)}
                            className="grid h-11 w-10 place-items-center text-muted hover:text-ink"
                          >
                            <PencilIcon />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </>
          )}
        </>
      )}
      {editing && (
        <EditItem
          trip={trip}
          list={list}
          item={editing}
          suggestions={suggestions}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** What a category picker has chosen: an existing category, none, or a new name. */
type CategoryValue =
  | { kind: "existing"; id: string }
  | { kind: "none" }
  | { kind: "new"; name: string };

function toChoice(v: CategoryValue): PackingCategoryChoice {
  if (v.kind === "new")
    return v.name.trim()
      ? { newCategory: v.name.trim() }
      : { categoryId: null };
  return { categoryId: v.kind === "existing" ? v.id : null };
}

/** Pick one of the list's categories or type a new one. */
function CategoryPicker({
  categories,
  value,
  onChange,
  suggestions,
  wrap = false,
}: {
  categories: PackingCategory[];
  value: CategoryValue;
  onChange: (v: CategoryValue) => void;
  suggestions: string[];
  /** Wrap chips onto more lines (in a sheet) rather than scroll sideways. */
  wrap?: boolean;
}) {
  const chip = (on: boolean) =>
    `min-h-10 whitespace-nowrap rounded-full px-3.5 text-sm font-semibold ${on ? "bg-ink text-white" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line)]"}`;
  const listId = `cat-suggest-${categories[0]?.id ?? "x"}`;
  const typed = value.kind === "new" ? value.name : "";
  const twin = typed.trim()
    ? categories.find((c) => categoryKey(c.name) === categoryKey(typed))
    : undefined;
  const offered = suggestions.filter(
    (s) => !categories.some((c) => categoryKey(c.name) === categoryKey(s)),
  );
  return (
    <div className="space-y-2">
      <div
        className={
          wrap
            ? "flex flex-wrap gap-1.5"
            : "-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1"
        }
        role="group"
        aria-label="Category"
      >
        <button
          type="button"
          aria-pressed={value.kind === "new"}
          onClick={() => onChange({ kind: "new", name: "" })}
          className={chip(value.kind === "new")}
        >
          + New category
        </button>
        {categories.map((c) => (
          <button
            type="button"
            key={c.id}
            aria-pressed={value.kind === "existing" && value.id === c.id}
            onClick={() => onChange({ kind: "existing", id: c.id })}
            className={chip(value.kind === "existing" && value.id === c.id)}
          >
            {c.name}
          </button>
        ))}
        {categories.length > 0 && (
          <button
            type="button"
            aria-pressed={value.kind === "none"}
            onClick={() => onChange({ kind: "none" })}
            className={chip(value.kind === "none")}
          >
            None
          </button>
        )}
      </div>
      {value.kind === "new" && (
        <div>
          <input
            className="field"
            autoFocus
            value={typed}
            onChange={(e) => onChange({ kind: "new", name: e.target.value })}
            placeholder="New category, e.g. Beach or Car"
            maxLength={40}
            aria-label="New category name"
            list={offered.length ? listId : undefined}
          />
          {offered.length > 0 && (
            <datalist id={listId}>
              {offered.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          )}
          {twin && (
            <p className="mt-1 text-sm text-muted">
              Goes into your existing “{twin.name}” category.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

const lastCategoryKey = (listId: string) => `packing:lastCategory:${listId}`;

function initialCategory(list: PackingList): CategoryValue {
  const last = localStorage.getItem(lastCategoryKey(list.id));
  if (last === "none" && list.categories.length) return { kind: "none" };
  const found =
    list.categories.find((c) => c.id === last) ?? list.categories[0];
  return found ? { kind: "existing", id: found.id } : { kind: "new", name: "" };
}

function AddItem({
  trip,
  list,
  part,
  suggestions,
}: {
  trip: TripDetail;
  list: PackingList;
  part: TripPart | null;
  suggestions: string[];
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  // New things go with the part in view; leave it empty for the whole trip.
  const [partIds, setPartIds] = useState<string[]>(part ? [part.id] : []);
  const [qty, setQty] = useState(1);
  const [toBuy, setToBuy] = useState(false);
  const [category, setCategory] = useState<CategoryValue>(() =>
    initialCategory(list),
  );
  const add = useMutation({
    mutationFn: () =>
      api.addPackingItem(trip.id, list.id, {
        name,
        quantity: qty,
        toBuy,
        partIds,
        ...toChoice(category),
      }),
    onSuccess: (item) => {
      qc.setQueryData<PackingList[]>(["packing", trip.id], (old) =>
        old?.map((l) =>
          l.id === list.id ? { ...l, items: [...l.items, item] } : l,
        ),
      );
      // A new category came back as an id: pick it for the next thing too.
      if (category.kind === "new") {
        qc.invalidateQueries({ queryKey: ["packing", trip.id] });
        if (item.categoryId)
          setCategory({ kind: "existing", id: item.categoryId });
      }
      localStorage.setItem(lastCategoryKey(list.id), item.categoryId ?? "none");
      setName("");
      setQty(1);
      setToBuy(false);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) add.mutate();
  };
  const pick = (v: CategoryValue) => {
    setCategory(v);
    if (v.kind !== "new")
      localStorage.setItem(
        lastCategoryKey(list.id),
        v.kind === "existing" ? v.id : "none",
      );
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input
          className="field flex-1"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Add an item…"
          maxLength={120}
          aria-label="Item name"
        />
        <input
          type="number"
          min={1}
          max={99}
          className="field w-16 px-2 text-center font-mono"
          value={qty}
          onChange={(e) =>
            setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
          }
          aria-label="Quantity"
        />
        <ToBuyToggle on={toBuy} onChange={setToBuy} />
        <button
          className="btn btn-primary w-12 rounded-[14px] px-0"
          disabled={add.isPending || !name.trim()}
          aria-label="Add item"
        >
          +
        </button>
      </div>
      <CategoryPicker
        categories={list.categories}
        value={category}
        onChange={pick}
        suggestions={suggestions}
      />
      {trip.parts.length > 0 && (
        <div className="flex items-center gap-2">
          <span className="label shrink-0">For</span>
          <div className="-mr-4 overflow-x-auto pr-4">
            <PartPicker
              parts={trip.parts}
              value={partIds}
              onChange={setPartIds}
            />
          </div>
        </div>
      )}
      <FormError error={add.error} />
    </form>
  );
}

function ToBuyToggle({
  on,
  onChange,
}: {
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label="Need to buy"
      title="Need to buy"
      onClick={() => onChange(!on)}
      className={`grid min-h-11 w-12 shrink-0 place-items-center rounded-[14px] ${on ? "bg-peach text-accent-ink shadow-[inset_0_0_0_2px_var(--color-tangerine)]" : "bg-card text-muted shadow-[inset_0_0_0_1px_var(--color-line)]"}`}
    >
      <CartIcon filled={on} />
    </button>
  );
}

/** Change everything about an item: name, amount, category, parts, to buy. Or remove it. */
function EditItem({
  trip,
  list,
  item,
  suggestions,
  onClose,
}: {
  trip: TripDetail;
  list: PackingList;
  item: PackingItem;
  suggestions: string[];
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const key = ["packing", trip.id];
  const [name, setName] = useState(item.name);
  const [qty, setQty] = useState(item.quantity);
  const [toBuy, setToBuy] = useState(item.toBuy);
  const [partIds, setPartIds] = useState(item.partIds);
  const [category, setCategory] = useState<CategoryValue>(() =>
    item.categoryId && list.categories.some((c) => c.id === item.categoryId)
      ? { kind: "existing", id: item.categoryId }
      : { kind: "none" },
  );
  const save = useMutation({
    mutationFn: () =>
      api.updatePackingItem(trip.id, item.id, {
        name,
        quantity: qty,
        toBuy,
        ...(trip.parts.length ? { partIds } : {}),
        ...toChoice(category),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: key });
      onClose();
    },
  });
  const remove = useMutation({
    mutationFn: () => api.deletePackingItem(trip.id, item.id),
    onSuccess: () => {
      qc.setQueryData<PackingList[]>(key, (old) =>
        old?.map((l) =>
          l.id === list.id
            ? { ...l, items: l.items.filter((i) => i.id !== item.id) }
            : l,
        ),
      );
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) save.mutate();
  };
  return (
    <Sheet title={`Edit ${item.name}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Edit item</h2>
          <CloseButton onClick={onClose} />
        </div>
        <div className="flex items-end gap-2">
          <label className="flex-1">
            <span className="label mb-1 block">Item</span>
            <input
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              required
            />
          </label>
          <label>
            <span className="label mb-1 block">How many</span>
            <input
              type="number"
              min={1}
              max={99}
              className="field w-20 px-2 text-center font-mono"
              value={qty}
              onChange={(e) =>
                setQty(Math.max(1, Math.min(99, Number(e.target.value) || 1)))
              }
            />
          </label>
          <ToBuyToggle on={toBuy} onChange={setToBuy} />
        </div>
        <div>
          <span className="label mb-1.5 block">Category</span>
          <CategoryPicker
            categories={list.categories}
            value={category}
            onChange={setCategory}
            suggestions={suggestions}
            wrap
          />
        </div>
        {trip.parts.length > 0 && (
          <div>
            <span className="label mb-1.5 block">For</span>
            <PartPicker
              parts={trip.parts}
              value={partIds}
              onChange={setPartIds}
              label={`Parts for ${item.name}`}
            />
          </div>
        )}
        <FormError error={save.error ?? remove.error} />
        <div className="flex items-center justify-between gap-3 border-t border-rule pt-4">
          <button
            type="button"
            className="btn btn-danger min-h-11"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Remove
          </button>
          <button
            className="btn btn-primary min-h-11 px-5"
            disabled={save.isPending || !name.trim()}
          >
            Save
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  );
}

function ArrangeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M7 4v16M4 7l3-3 3 3M17 20V4M14 17l3 3 3-3" />
    </svg>
  );
}

export function CartIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[18px] w-[18px]"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path
        d="M3 4h2.2l2.3 11h10.8l2-8H6.4"
        fill={filled ? "currentColor" : "none"}
        fillOpacity={filled ? 0.22 : 0}
      />
      <circle cx="9.5" cy="19.5" r="1.5" />
      <circle cx="17" cy="19.5" r="1.5" />
    </svg>
  );
}
