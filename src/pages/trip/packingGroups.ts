import type { PackingItem, PackingList } from "../../../shared/types";

export const NO_CATEGORY_LABEL = "No category";

/** Each category in order, then "No category", with the items in each. Empty groups are left out unless `keepEmpty`. */
export function groupItems(list: PackingList, items: PackingItem[], keepEmpty = false) {
  const groups: { id: string | null; name: string; items: PackingItem[] }[] = list.categories.map((c) => ({
    id: c.id,
    name: c.name,
    items: items.filter((i) => i.categoryId === c.id),
  }));
  const known = new Set(list.categories.map((c) => c.id));
  groups.push({ id: null, name: NO_CATEGORY_LABEL, items: items.filter((i) => !i.categoryId || !known.has(i.categoryId)) });
  return keepEmpty ? groups : groups.filter((g) => g.items.length);
}
