/**
 * The split view's address (spec D5, CON-185): a list keeps its own query, and `fiche` names the
 * record open beside it. `onglet` is that record's tab: `tab` was the lists' own word before the
 * views, and old links still use it. Both go when the record changes or closes.
 */
export const RECORD = "fiche";
export const RECORD_TAB = "onglet";

/** the number at the end of a record's own address, when the pane can show it */
export function recordNumber(href: string | null | undefined, pattern: RegExp): string | null {
  const n = (href ?? "").split(/[?#]/)[0].split("/").pop() ?? "";
  return pattern.test(n) ? n : null;
}

/** the list's address with this record open beside it, or closed (null) */
export function withRecord(search: string, number: string | null): string {
  const p = new URLSearchParams(search);
  p.delete(RECORD);
  p.delete(RECORD_TAB);
  if (number) p.set(RECORD, number);
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}

/** a tab of the record: in the pane the list's query stays, on its own page there is only the tab */
export function tabSearch(search: string, tab: string, pane: boolean): string {
  if (!pane) return `?tab=${tab}`;
  const p = new URLSearchParams(search);
  p.set(RECORD_TAB, tab);
  return `?${p}`;
}

export const REQUEST_NUMBER = /^D-\d{4}-\d{4,}$/;
export const ORDER_NUMBER = /^C-\d{4}-\d{4,}$/;
/** the records a pane can show: a name, not the pattern, because a server page cannot hand a RegExp to the browser */
export const SPLIT = {
  request: { path: "/admin/requests", number: REQUEST_NUMBER },
  order: { path: "/admin/orders", number: ORDER_NUMBER },
} as const;
export type SplitKind = keyof typeof SPLIT;
