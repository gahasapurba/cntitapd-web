/** Any FAQ-like row (AppItem or a test object). */
type Orderable = { id?: unknown; sortOrder?: unknown; createdAt?: unknown };

/** Display order of FAQs (admin list and public page): sort_order, then oldest first. */
export function orderFaqs<T extends Orderable>(faqs: T[]): T[] {
  return [...faqs].sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
}

/**
 * Moves `item` one place up (-1) or down (+1) within `visible` (the list as shown, possibly
 * filtered) and returns the FAQs whose sort_order must change, renumbered 10, 20, 30… over the
 * whole ordered list so the public page follows the same order.
 */
export function moveFaq<T extends Orderable>(all: T[], visible: T[], item: T, dir: -1 | 1): T[] {
  const idx = visible.findIndex((f) => f.id === item.id);
  const swapWith = visible[idx + dir];
  if (idx < 0 || !swapWith) return [];
  const ordered = orderFaqs(all);
  const a = ordered.findIndex((f) => f.id === item.id);
  const b = ordered.findIndex((f) => f.id === swapWith.id);
  [ordered[a], ordered[b]] = [ordered[b], ordered[a]];
  return ordered
    .map((f, i) => ({ f, order: (i + 1) * 10 }))
    .filter(({ f, order }) => (Number(f.sortOrder) || 0) !== order)
    .map(({ f, order }) => ({ ...f, sortOrder: order }) as T);
}
