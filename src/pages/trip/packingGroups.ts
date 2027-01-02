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

/**
 * Why a just-added item won't appear in the list as it's shown right now, or null if it will.
 * "part": it isn't tagged for the part being viewed. "filters": a filter hides it.
 */
export function whyHidden(
  item: Pick<PackingItem, "partIds" | "toBuy" | "packed">,
  view: { partId: string | null; toBuyOnly: boolean; hidePacked: boolean; pickedCategories: string[]; categoryKey: string },
): "part" | "filters" | null {
  if (view.partId && item.partIds.length > 0 && !item.partIds.includes(view.partId)) return "part";
  if (view.toBuyOnly && !item.toBuy) return "filters";
  if (view.hidePacked && item.packed) return "filters";
  if (view.pickedCategories.length && !view.pickedCategories.includes(view.categoryKey)) return "filters";
  return null;
}
