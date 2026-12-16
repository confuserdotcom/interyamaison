import { z } from "zod";
import { LAYOUTS } from "@/lib/admin/ui-cookie";
import { parseView, writeView, type ViewQuery, type ViewSpec } from "./query";

/**
 * Saved views (ADR 0007, CON-90): a name for a list's address, kept in `admin_views`.
 *
 * The row stores the parsed query (`ViewQuery`), never the raw address. On every read it goes
 * back through the page's own `parseView`, so a filter renamed or dropped since the view was
 * saved falls back to the default instead of breaking the page or the sidebar.
 *
 * A saved view always opens in its own layout: its link carries `view=` even when that is the
 * page's default, or the device's remembered layout (cookie `adm-ui`) would win.
 */

export const NAME_MAX = 60;

/** what the client sends and the server checks before it writes a row */
export const ViewName = z
  .string()
  .transform((s) => s.trim().replace(/\s+/g, " "))
  .pipe(z.string().min(1).max(NAME_MAX));

/** the stored shape, read leniently: anything it does not know is dropped, never thrown */
const Stored = z
  .object({
    view: z.string().optional().catch(undefined),
    q: z.string().optional().catch(undefined),
    f: z.record(z.string(), z.array(z.string())).optional().catch(undefined),
    sort: z.object({ key: z.string(), dir: z.enum(["asc", "desc"]) }).optional().catch(undefined),
    group: z.string().nullable().optional().catch(undefined),
    hide: z.array(z.string()).optional().catch(undefined),
  })
  .catch({});

/** a stored query (or a guess at one) back into address parameters, before the page checks them */
function toParams(raw: unknown): URLSearchParams {
  const s = Stored.parse(raw);
  const p = new URLSearchParams();
  if (s.view && (LAYOUTS as readonly string[]).includes(s.view)) p.set("view", s.view);
  if (s.q) p.set("q", s.q);
  const pairs = Object.entries(s.f ?? {}).flatMap(([k, vs]) => vs.map((v) => `${k}:${v}`));
  if (pairs.length) p.set("f", pairs.join(","));
  if (s.sort) p.set("sort", `${s.sort.dir === "desc" ? "-" : ""}${s.sort.key}`);
  if (s.group !== undefined) p.set("group", s.group ?? "");
  if (s.hide?.length) p.set("hide", s.hide.join(","));
  return p;
}

/** a stored query, checked again against the page as it is today */
export function readSaved(spec: ViewSpec, raw: unknown): ViewQuery {
  return parseView(spec, toParams(raw));
}

/** the address of a view with its layout always written, so the link opens what was saved */
export function pinnedQuery(spec: ViewSpec, v: ViewQuery): string {
  const qs = new URLSearchParams(writeView(spec, v));
  if (!qs.has("view")) {
    const out = new URLSearchParams({ view: v.view });
    qs.forEach((val, key) => out.append(key, val));
    return out.toString();
  }
  return qs.toString();
}

/** the link a saved view opens */
export function savedHref(spec: ViewSpec, path: string, raw: unknown): string {
  return `${path}?${pinnedQuery(spec, readSaved(spec, raw))}`;
}

/**
 * Whether the address on screen is this saved view, for the sidebar's selected row. Both sides go
 * through the page's parser, so the order of filters or a default left out does not matter. An
 * address without `view=` is read as the page's default layout.
 */
export function isSavedHere(spec: ViewSpec, here: URLSearchParams, raw: unknown): boolean {
  return pinnedQuery(spec, parseView(spec, here)) === pinnedQuery(spec, readSaved(spec, raw));
}

/** true when the view shows something other than the page's plain default, so saving it means something */
export function worthSaving(spec: ViewSpec, v: ViewQuery): boolean {
  return writeView(spec, v) !== "";
}
