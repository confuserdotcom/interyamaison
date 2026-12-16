import { pinnedQuery, readSaved } from "./saved";
import { parseView, type ViewQuery, type ViewSpec } from "./query";

/**
 * The tabs above a list (spec D12, CON-185): one field's values ("À confirmer", "En cours"), then the
 * saved views. A count is what the tab would show with the search and the other filters as they
 * are: the page's own `select` answers it, so a tab never promises rows the list does not have.
 */
export type TabCounts = { field: string; all: number; by: Record<string, number> };

export function countTabs(query: ViewQuery, field: string, values: readonly string[], count: (q: ViewQuery) => number): TabCounts {
  const { [field]: _own, ...others } = query.f;
  return {
    field,
    all: count({ ...query, f: others }),
    by: Object.fromEntries(values.map((v) => [v, count({ ...query, f: { ...others, [field]: [v] } })])),
  };
}

export type SavedTab = { id: string; name: string; href: string; here: boolean; count: number };

/** a saved view brings its own search and filters: its count ignores the ones on screen */
export function savedTabs(
  rows: readonly { id: string; name: string; query: unknown }[],
  spec: ViewSpec,
  path: string,
  params: URLSearchParams,
  count: (q: ViewQuery) => number,
): SavedTab[] {
  const now = pinnedQuery(spec, parseView(spec, params));
  return rows.map((r) => {
    const q = readSaved(spec, r.query);
    const qs = pinnedQuery(spec, q);
    return { id: r.id, name: r.name, href: `${path}?${qs}`, here: qs === now, count: count(q) };
  });
}
