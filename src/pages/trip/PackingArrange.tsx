import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { PackingItem, PackingList, TripDetail } from "../../../shared/types";
import { api } from "../../lib/api";
import { FormError } from "../../components/ui";
import { groupItems } from "./packingGroups";

/** Container id for items with no category. Category ids are UUIDs, so this can't clash. */
const NONE = "none";
type Columns = Record<string, string[]>;

/**
 * Arrange mode: drag items to reorder them or move them to another category,
 * and add, rename, reorder or delete categories. Filters are set aside here so
 * everything in view can be moved.
 */
export function ArrangeList({ trip, list, items, onDone }: { trip: TripDetail; list: PackingList; items: PackingItem[]; onDone: () => void }) {
  const qc = useQueryClient();
  const key = ["packing", trip.id];
  const groups = groupItems(list, items, true);
  const fromData: Columns = Object.fromEntries(groups.map((g) => [g.id ?? NONE, g.items.map((i) => i.id)]));
  // While dragging, the columns live here; otherwise they follow the data.
  const [dragging, setDragging] = useState<Columns | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = dragging ?? fromData;
  const byId = new Map(items.map((i) => [i.id, i]));

  const patchList = (fn: (l: PackingList) => PackingList) =>
    qc.setQueryData<PackingList[]>(key, (old) => old?.map((l) => (l.id === list.id ? fn(l) : l)));
  const refresh = () => qc.invalidateQueries({ queryKey: key });

  const order = useMutation({
    mutationFn: ({ column, ids }: { column: string; ids: string[] }) => api.orderPackingItems(trip.id, list.id, column === NONE ? null : column, ids),
    onMutate: ({ column, ids }) =>
      patchList((l) => ({
        ...l,
        items: l.items.map((i) => {
          const at = ids.indexOf(i.id);
          return at < 0 ? i : { ...i, categoryId: column === NONE ? null : column, position: at };
        }),
      })),
    onSettled: refresh,
  });
  const orderCategories = useMutation({
    mutationFn: (ids: string[]) => api.orderPackingCategories(trip.id, list.id, ids),
    onMutate: (ids) =>
      patchList((l) => ({
        ...l,
        categories: ids.map((id, position) => ({ ...l.categories.find((c) => c.id === id)!, position })),
      })),
    onSettled: refresh,
  });
  const removeCategory = useMutation({
    mutationFn: (id: string) => api.deletePackingCategory(trip.id, id),
    onMutate: (id) =>
      patchList((l) => ({
        ...l,
        categories: l.categories.filter((c) => c.id !== id),
        items: l.items.map((i) => (i.categoryId === id ? { ...i, categoryId: null } : i)),
      })),
    onSettled: refresh,
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const find = (cols: Columns, id: UniqueIdentifier) => {
    const s = String(id);
    if (s in cols) return s;
    return Object.keys(cols).find((c) => cols[c].includes(s));
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    setActiveId(String(active.id));
    setDragging(fromData);
  };

  // Moving over another category moves the item into it straight away, so it can be placed there.
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDragging((prev) => {
      const cols = prev ?? fromData;
      const from = find(cols, active.id);
      const to = find(cols, over.id);
      if (!from || !to || from === to) return prev;
      const id = String(active.id);
      const target = cols[to];
      const overIndex = target.indexOf(String(over.id));
      const at = overIndex >= 0 ? overIndex : target.length;
      return { ...cols, [from]: cols[from].filter((x) => x !== id), [to]: [...target.slice(0, at), id, ...target.slice(at)] };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const cols = dragging ?? fromData;
    const id = String(active.id);
    const column = find(cols, id);
    setActiveId(null);
    setDragging(null);
    if (!column || !over) return;
    let ids = cols[column];
    const overIndex = ids.indexOf(String(over.id));
    const from = ids.indexOf(id);
    if (overIndex >= 0 && overIndex !== from) ids = arrayMove(ids, from, overIndex);
    const before = fromData[column] ?? [];
    const unchanged = before.length === ids.length && before.every((x, i) => x === ids[i]);
    if (!unchanged) order.mutate({ column, ids });
  };

  const onDragCancel = () => {
    setActiveId(null);
    setDragging(null);
  };

  const moveCategory = (id: string, by: -1 | 1) => {
    const ids = list.categories.map((c) => c.id);
    const at = ids.indexOf(id);
    if (at + by < 0 || at + by >= ids.length) return;
    orderCategories.mutate(arrayMove(ids, at, at + by));
  };

  const active = activeId ? byId.get(activeId) : undefined;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-mint px-4 py-3 text-forest">
        <p className="text-sm font-semibold">Drag items by their handle to reorder them or move them to another category.</p>
        <button type="button" className="btn btn-primary min-h-11 shrink-0 px-5" onClick={onDone}>
          Done
        </button>
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={onDragCancel}>
        {groups.map((g, index) => {
          const column = g.id ?? NONE;
          const ids = columns[column] ?? [];
          const category = g.id ? list.categories.find((c) => c.id === g.id) : undefined;
          return (
            <section key={column}>
              {category ? (
                <CategoryHeader
                  trip={trip}
                  name={category.name}
                  id={category.id}
                  count={ids.length}
                  first={index === 0}
                  last={index === list.categories.length - 1}
                  onMove={(by) => moveCategory(category.id, by)}
                  onDelete={() => removeCategory.mutate(category.id)}
                />
              ) : (
                <h3 className="label mb-2 flex min-h-11 items-center">{g.name}</h3>
              )}
              <Column id={column} empty={ids.length === 0}>
                <SortableContext id={column} items={ids} strategy={verticalListSortingStrategy}>
                  {ids.map((id) => {
                    const item = byId.get(id);
                    return item ? <SortableRow key={id} item={item} /> : null;
                  })}
                </SortableContext>
              </Column>
            </section>
          );
        })}
        <DragOverlay>{active ? <Row item={active} lifted /> : null}</DragOverlay>
      </DndContext>

      <AddCategory trip={trip} list={list} />
      <FormError error={order.error ?? orderCategories.error ?? removeCategory.error} />
    </div>
  );
}

function Column({ id, empty, children }: { id: string; empty: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <ul ref={setNodeRef} className={`card min-h-14 divide-y divide-rule ${isOver && empty ? "ring-2 ring-leaf" : ""}`}>
      {children}
      {empty && <li className="grid min-h-14 place-items-center px-3 text-sm text-muted">Drop items here</li>}
    </ul>
  );
}

function SortableRow({ item }: { item: PackingItem }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={isDragging ? "opacity-40" : ""}>
      <Row
        item={item}
        handle={
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Move ${item.name}`}
            className="grid h-11 w-10 shrink-0 cursor-grab touch-none place-items-center text-muted hover:text-ink active:cursor-grabbing"
          >
            <GripIcon />
          </button>
        }
      />
    </li>
  );
}

function Row({ item, handle, lifted = false }: { item: PackingItem; handle?: ReactNode; lifted?: boolean }) {
  return (
    <div className={`flex min-h-12 select-none items-center gap-2 px-1 ${lifted ? "rounded-[14px] bg-card shadow-[var(--shadow-soft)] ring-1 ring-line" : ""}`}>
      {handle ?? (
        <span className="grid h-11 w-10 shrink-0 place-items-center text-ink" aria-hidden>
          <GripIcon />
        </span>
      )}
      <span className={`flex-1 ${item.packed ? "text-muted line-through" : ""}`}>{item.name}</span>
      {item.quantity > 1 && <span className="pr-3 font-mono text-sm text-muted">×{item.quantity}</span>}
    </div>
  );
}

function CategoryHeader({
  trip,
  id,
  name,
  count,
  first,
  last,
  onMove,
  onDelete,
}: {
  trip: TripDetail;
  id: string;
  name: string;
  count: number;
  first: boolean;
  last: boolean;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}) {
  const qc = useQueryClient();
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState(name);
  const rename = useMutation({
    mutationFn: () => api.renamePackingCategory(trip.id, id, draft),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["packing", trip.id] });
      setRenaming(false);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (draft.trim() && draft.trim() !== name) rename.mutate();
    else setRenaming(false);
  };
  const iconBtn = "grid h-11 w-10 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent";

  if (renaming) {
    return (
      <form onSubmit={submit} className="mb-2 space-y-1">
        <div className="flex gap-2">
          <input className="field flex-1" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} aria-label={`New name for ${name}`} />
          <button type="button" className="btn min-h-11" onClick={() => { setDraft(name); setRenaming(false); }}>
            Cancel
          </button>
          <button className="btn btn-primary min-h-11" disabled={rename.isPending || !draft.trim()}>
            Save
          </button>
        </div>
        <p className="text-sm text-muted">Use the name of another category to merge the two.</p>
        <FormError error={rename.error} />
      </form>
    );
  }
  return (
    <div className="mb-2 flex items-center gap-1">
      <h3 className="label flex-1">{name}</h3>
      <button type="button" className={iconBtn} disabled={first} onClick={() => onMove(-1)} aria-label={`Move ${name} up`}>
        <Chevron up />
      </button>
      <button type="button" className={iconBtn} disabled={last} onClick={() => onMove(1)} aria-label={`Move ${name} down`}>
        <Chevron />
      </button>
      <button type="button" className={iconBtn} onClick={() => setRenaming(true)} aria-label={`Rename ${name}`}>
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
          <path d="m13.5 6.5 4 4" />
        </svg>
      </button>
      <button
        type="button"
        className={`${iconBtn} hover:text-danger`}
        onClick={onDelete}
        aria-label={count ? `Delete ${name}; its ${count} ${count === 1 ? "item moves" : "items move"} to No category` : `Delete ${name}`}
        title={count ? "Delete category. Its items stay, with no category." : "Delete category"}
      >
        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
        </svg>
      </button>
    </div>
  );
}

function AddCategory({ trip, list }: { trip: TripDetail; list: PackingList }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const add = useMutation({
    mutationFn: () => api.addPackingCategory(trip.id, list.id, name),
    onSuccess: () => {
      setName("");
      qc.invalidateQueries({ queryKey: ["packing", trip.id] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim()) add.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-1">
      <label className="label block" htmlFor="new-category">
        Add a category
      </label>
      <div className="flex gap-2">
        <input id="new-category" className="field flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Beach or Car" maxLength={40} />
        <button className="btn btn-primary min-h-11 px-5" disabled={add.isPending || !name.trim()}>
          Add
        </button>
      </div>
      <FormError error={add.error} />
    </form>
  );
}

function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={up ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden>
      <circle cx="9" cy="6" r="1.6" />
      <circle cx="15" cy="6" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="18" r="1.6" />
      <circle cx="15" cy="18" r="1.6" />
    </svg>
  );
}
