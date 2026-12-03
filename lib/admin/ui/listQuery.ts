/**
 * The state of an admin list (search, tab, filters) lives in the address, so a filtered view
 * can be bookmarked, shared on WhatsApp and survives a reload (docs/specs/2026-12-03-admin-redesign.md,
 * principle 3). Pure: pages read it on the server, DataList builds links with it.
 */

export type SearchParams = Record<string, string | string[] | undefined>;

export type ListQuery<Tab extends string = string> = {
  q: string;
  tab: Tab;
  filters: Record<string, string>;
};

/** Longer than any name, phone or order number; stops a pasted essay reaching the database. */
const MAX_Q = 80;
/** Keys with their own meaning; everything else is a filter. "page" belongs to the pager. */
const RESERVED = new Set(["q", "tab", "page"]);

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export function readListQuery<Tab extends string>(params: SearchParams, tabs: readonly Tab[]): ListQuery<Tab> {
  const rawTab = first(params.tab);
  const tab = (tabs as readonly string[]).includes(rawTab ?? "") ? (rawTab as Tab) : tabs[0];
  const filters: Record<string, string> = {};
  for (const [k, v] of Object.entries(params)) {
    const value = first(v);
    if (!RESERVED.has(k) && value) filters[k] = value;
  }
  return { q: (first(params.q) ?? "").trim().slice(0, MAX_Q), tab, filters };
}

export type ListChange = {
  q?: string;
  tab?: string;
  /** null removes the filter */
  filters?: Record<string, string | null>;
};

/** The address of `path` showing `query` with `change` applied. Always back on page 1. */
export function listHref<Tab extends string>(
  path: string,
  query: ListQuery<Tab>,
  tabs: readonly Tab[],
  change: ListChange = {},
): string {
  const q = change.q ?? query.q;
  const tab = change.tab ?? query.tab;
  const filters: Record<string, string | null> = { ...query.filters, ...change.filters };

  const out = new URLSearchParams();
  if (q) out.set("q", q);
  if (tab !== tabs[0]) out.set("tab", tab);
  for (const k of Object.keys(filters).sort()) {
    const v = filters[k];
    if (v) out.set(k, v);
  }
  const s = out.toString();
  return s ? `${path}?${s}` : path;
}
