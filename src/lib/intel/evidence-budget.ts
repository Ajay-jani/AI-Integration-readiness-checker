/**
 * Chooses evidence that fits a size limit. Everything fits: keep everything. Otherwise take one item per page in turn
 * (pages in priority order), so a small request still shows the whole site and not only the home page.
 */
export function pickWithinBudget<T>(items: { item: T; group: string; size: number }[], maxChars: number): T[] {
  if (items.reduce((n, i) => n + i.size, 0) <= maxChars) return items.map((i) => i.item);
  const groups = new Map<string, { item: T; size: number }[]>();
  for (const i of items) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  const out: T[] = [];
  let left = maxChars;
  for (let row = 0; [...groups.values()].some((g) => row < g.length); row++)
    for (const g of groups.values()) {
      const next = g[row];
      if (!next || next.size > left) continue;
      out.push(next.item);
      left -= next.size;
    }
  return out;
}
