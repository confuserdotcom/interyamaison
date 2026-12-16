import { z } from "zod";
import { LAYOUTS, type Layout } from "@/lib/admin/ui-cookie";

/**
 * What a list page shows, kept in the address (ADR 0007): `?view=&q=&f=&sort=&group=`.
 * The URL is the source of truth, so a link sent on WhatsApp opens the same view.
 *
 *   view   list | board | cards                       (only the layouts the page offers)
 *   q      free search, trimmed, at most 100 characters
 *   f      field:value pairs, comma separated; one field twice means either value
 *          (`f=stage:new,stage:quoted,city:oujda`)
 *   sort   a sort key, `-` in front for descending   (`-last`)
 *   group  a filter field the board makes columns of, or a list makes sections of; empty is none
 *   hide   columns a list hides, comma separated (`hide=created,due`), on pages that offer it (CON-176).
 *          The hidden ones, not the shown ones: a column added later shows, and old links keep working
 *
 * Every read falls back to the page's default part by part and never throws: links live for
 * years in chats and saved views. Renaming a filter or a value needs a mapping here, never a
 * silent change of meaning.
 */

export type { Layout };
export type Sort = { key: string; dir: "asc" | "desc" };
export type ViewQuery = { view: Layout; q: string; f: Record<string, string[]>; sort: Sort; group: string | null; hide?: string[] };

type Spec = {
  layouts: readonly Layout[];
  /** each field with the schema its values must pass; a value with `,` or `:` can never pass */
  filters: Record<string, z.ZodType<string>>;
  sorts: readonly string[];
  /** fields the board may make columns of: each must be a filter field */
  groups: readonly string[];
  defaults: { view: Layout; sort: string; group: string | null };
  /** columns a person may hide in the list layout (Affichage); the main one is never among them */
  columns?: readonly string[];
};
export type ViewSpec = Spec & { readonly defaultSort: Sort };

const Q_MAX = 100;
const VALUE = /^[^,:]+$/;

function readSort(raw: string, sorts: readonly string[]): Sort | null {
  const desc = raw.startsWith("-");
  const key = desc ? raw.slice(1) : raw;
  return sorts.includes(key) ? { key, dir: desc ? "desc" : "asc" } : null;
}

/** checks a page's setup once, when its module loads, so a typo fails in dev and in tests */
export function defineView(spec: Spec): ViewSpec {
  const { layouts, filters, sorts, groups, defaults } = spec;
  if (!layouts.length || layouts.some((l) => !LAYOUTS.includes(l))) throw new Error("defineView: unknown layout");
  if (!layouts.includes(defaults.view)) throw new Error(`defineView: default view "${defaults.view}" is not offered`);
  const defaultSort = readSort(defaults.sort, sorts);
  if (!defaultSort) throw new Error(`defineView: default sort "${defaults.sort}" is not a sort key`);
  for (const g of groups) if (!(g in filters)) throw new Error(`defineView: group "${g}" is not a filter field`);
  if (defaults.group !== null && !groups.includes(defaults.group)) throw new Error(`defineView: default group "${defaults.group}" is not a group`);
  if (spec.columns && new Set(spec.columns).size !== spec.columns.length) throw new Error("defineView: a column is listed twice");
  return { ...spec, defaultSort };
}

/** `remembered` is this device's last layout for the page (cookie `adm-ui`), used only when the URL has none */
export function parseView(spec: ViewSpec, params: URLSearchParams, remembered?: Layout): ViewQuery {
  const offered = (v: unknown): v is Layout => spec.layouts.includes(v as Layout);
  const urlView = params.get("view");
  const view = offered(urlView) ? urlView : offered(remembered) ? remembered : spec.defaults.view;

  const q = (params.get("q") ?? "").trim().slice(0, Q_MAX);

  const f: Record<string, string[]> = {};
  for (const pair of (params.get("f") ?? "").split(",")) {
    const at = pair.indexOf(":");
    if (at < 1) continue;
    const field = pair.slice(0, at);
    const value = pair.slice(at + 1);
    const schema = Object.hasOwn(spec.filters, field) ? spec.filters[field] : undefined;
    if (!schema || !VALUE.test(value) || !schema.safeParse(value).success) continue;
    if (!(f[field] ??= []).includes(value)) f[field].push(value);
  }
  // one canonical order, so the same view always compares and links the same
  for (const k of Object.keys(f)) f[k].sort();

  const sort = readSort(params.get("sort") ?? "", spec.sorts) ?? spec.defaultSort;

  const g = params.get("group");
  // `group=` (empty) is "no group", written when the page groups by default and someone turns it off
  const group = g === "" ? null : g !== null && spec.groups.includes(g) ? g : spec.defaults.group;

  if (!spec.columns) return { view, q, f, sort, group };
  const asked = (params.get("hide") ?? "").split(",");
  const hide = spec.columns.filter((c) => asked.includes(c)).sort();
  return { view, q, f, sort, group, hide };
}

/** the query string without `?`, holding only what differs from the defaults, in a stable order */
export function writeView(spec: ViewSpec, v: ViewQuery): string {
  const out = new URLSearchParams();
  if (v.view !== spec.defaults.view) out.set("view", v.view);
  if (v.q.trim()) out.set("q", v.q.trim().slice(0, Q_MAX));
  const pairs = Object.keys(v.f)
    .filter((k) => Object.hasOwn(spec.filters, k))
    .sort()
    .flatMap((k) => [...new Set(v.f[k])].sort().map((val) => `${k}:${val}`));
  if (pairs.length) out.set("f", pairs.join(","));
  const sort = `${v.sort.dir === "desc" ? "-" : ""}${v.sort.key}`;
  if (sort !== spec.defaults.sort) out.set("sort", sort);
  if (v.group !== spec.defaults.group) out.set("group", v.group ?? "");
  const hide = [...new Set((v.hide ?? []).filter((c) => spec.columns?.includes(c)))].sort();
  if (hide.length) out.set("hide", hide.join(","));
  return out.toString();
}
