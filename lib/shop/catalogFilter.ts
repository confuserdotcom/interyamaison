/**
 * The catalogue's filters, read from the address (`?room=salon&budget=1000-2000`). The page is
 * built once and cached (CON-356); the browser applies them, so this is the one place that says
 * which piece a filter keeps. Pure, so it is tested.
 */
/** min: the lowest price, 0 for a piece on quote, which no budget keeps: its price is not known */
export type Filterable = { rooms: readonly string[]; min: number };
export type Filters = { room?: string; budget?: string };

/** the budget's bounds in DH, lower included, upper excluded; null where open */
export function budgetBounds(budget?: string): [number | null, number | null] {
  const [lo, hi] = (budget ?? "").split("-").map((n) => (n && Number.isFinite(Number(n)) ? Number(n) : null));
  return [lo ?? null, hi ?? null];
}

export function keeps(p: Filterable, { room, budget }: Filters): boolean {
  const [lo, hi] = budgetBounds(budget);
  return (!room || p.rooms.includes(room)) && (p.min > 0 || (lo == null && hi == null)) && (lo == null || p.min >= lo) && (hi == null || p.min < hi);
}

/** the same filters with one of them changed (undefined removes it), as a query string ("" when none) */
export function withFilter(f: Filters, patch: Filters): string {
  const next = { ...f, ...patch };
  const q = new URLSearchParams();
  if (next.room) q.set("room", next.room);
  if (next.budget) q.set("budget", next.budget);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * Which pieces an address keeps, as their places in the list; null when it asks for no filter.
 * The cached page inlines this function as a script that runs before the list is first drawn
 * (CatalogueBody), so a filtered link opened from outside shows the right pieces from its first
 * frame, not every piece until the page's script has loaded. So it names nothing from outside
 * itself and keeps to syntax every phone browser reads. `keeps` above is the same rule; a test holds them together.
 */
export function keptBySearch(search: string, items: { r: readonly string[]; m: number }[]): number[] | null {
  const q = new URLSearchParams(search);
  const room = q.get("room"), budget = q.get("budget");
  if (!room && !budget) return null;
  const parts = (budget || "").split("-");
  const num = function (s: string | undefined) { return s && isFinite(Number(s)) ? Number(s) : null; };
  const lo = num(parts[0]), hi = num(parts[1]);
  const out: number[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if ((!room || it.r.indexOf(room) >= 0) && (it.m > 0 || (lo === null && hi === null)) && (lo === null || it.m >= lo) && (hi === null || it.m < hi)) out.push(i);
  }
  return out;
}
