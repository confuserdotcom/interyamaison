/**
 * The catalogue's filters, read from the address (`?room=salon&budget=1000-2000`). The page is
 * built once and cached (CON-356); the browser applies them, so this is the one place that says
 * which piece a filter keeps. Pure, so it is tested.
 */
/** min: the lowest price, 0 for a piece on quote, which no budget keeps: its price is not known */
export type Filterable = { rooms: readonly string[]; min: number; /** its colours (lib/shop/tones.ts) */ tones?: readonly string[] };
/** sort: "low" or "high", by price; anything else is the atelier's own order */
export type Filters = { room?: string; budget?: string; tone?: string; sort?: string };

/** the budget's bounds in DH, lower included, upper excluded; null where open */
export function budgetBounds(budget?: string): [number | null, number | null] {
  const [lo, hi] = (budget ?? "").split("-").map((n) => (n && Number.isFinite(Number(n)) ? Number(n) : null));
  return [lo ?? null, hi ?? null];
}

export function keeps(p: Filterable, { room, budget, tone }: Filters, [lo, hi] = budgetBounds(budget)): boolean {
  return (!room || p.rooms.includes(room)) && (!tone || !!p.tones?.includes(tone)) && (p.min > 0 || (lo == null && hi == null)) && (lo == null || p.min >= lo) && (hi == null || p.min < hi);
}

/** the places in the list of the pieces the filters keep, in the order asked for; a piece on quote has no price and comes last */
export function shownBy(items: readonly Filterable[], f: Filters): number[] {
  const bounds = budgetBounds(f.budget), kept: number[] = [];
  for (let i = 0; i < items.length; i++) if (keeps(items[i], f, bounds)) kept.push(i);
  if (f.sort !== "low" && f.sort !== "high") return kept;
  const dir = f.sort === "low" ? 1 : -1;
  return kept.sort((a, b) => { const x = items[a].min, y = items[b].min; return x > 0 && y > 0 ? (x - y) * dir || a - b : x > 0 ? -1 : y > 0 ? 1 : a - b; });
}

/** the same filters with one of them changed (undefined removes it), as a query string ("" when none) */
export function withFilter(f: Filters, patch: Filters): string {
  const next = { ...f, ...patch };
  const q = new URLSearchParams();
  for (const k of ["room", "budget", "tone", "sort"] as const) if (next[k]) q.set(k, next[k]);
  const s = q.toString();
  return s ? `?${s}` : "";
}

/**
 * Which pieces an address keeps, as their places in the list and in its order; null when it asks for nothing.
 * The cached page inlines this function as a script that runs before the list is first drawn
 * (CatalogueBody), so a filtered link opened from outside shows the right pieces from its first
 * frame, not every piece until the page's script has loaded. So it names nothing from outside
 * itself and keeps to syntax every phone browser reads. `shownBy` above is the same rule; a test holds them together.
 */
export function keptBySearch(search: string, items: { r: readonly string[]; m: number; t?: readonly string[] }[]): number[] | null {
  const q = new URLSearchParams(search);
  const room = q.get("room"), budget = q.get("budget"), tone = q.get("tone"), sort = q.get("sort");
  const dir = sort === "low" ? 1 : sort === "high" ? -1 : 0;
  if (!room && !budget && !tone && !dir) return null;
  const parts = (budget || "").split("-");
  const num = function (s: string | undefined) { return s && isFinite(Number(s)) ? Number(s) : null; };
  const lo = num(parts[0]), hi = num(parts[1]);
  const out: number[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if ((!room || it.r.indexOf(room) >= 0) && (!tone || (it.t || []).indexOf(tone) >= 0) && (it.m > 0 || (lo === null && hi === null)) && (lo === null || it.m >= lo) && (hi === null || it.m < hi)) out.push(i);
  }
  if (dir) out.sort(function (a, b) { const x = items[a].m, y = items[b].m; return x > 0 && y > 0 ? (x - y) * dir || a - b : x > 0 ? -1 : y > 0 ? 1 : a - b; });
  return out;
}
