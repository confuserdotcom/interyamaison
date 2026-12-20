/**
 * The catalogue's filters, read from the address (`?room=salon&budget=1000-2000`). The page is
 * built once and cached (CON-356); the browser applies them, so this is the one place that says
 * which piece a filter keeps. Pure, so it is tested.
 */
export type Filterable = { rooms: readonly string[]; min: number };
export type Filters = { room?: string; budget?: string };

/** the budget's bounds in DH, lower included, upper excluded; null where open */
export function budgetBounds(budget?: string): [number | null, number | null] {
  const [lo, hi] = (budget ?? "").split("-").map((n) => (n && Number.isFinite(Number(n)) ? Number(n) : null));
  return [lo ?? null, hi ?? null];
}

export function keeps(p: Filterable, { room, budget }: Filters): boolean {
  const [lo, hi] = budgetBounds(budget);
  return (!room || p.rooms.includes(room)) && (lo == null || p.min >= lo) && (hi == null || p.min < hi);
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
