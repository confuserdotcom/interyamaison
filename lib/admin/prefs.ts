import { PLACE_KEYS, PLACE_OF, type NavGroup, type NavItem, placePagesFor } from "@/lib/admin/nav";
import type { Role } from "@/lib/admin/permissions/matrix";

/**
 * A person's own sidebar (CON-91, ADR 0007): which places they hid and the order they put them
 * in. Stored in `admin_prefs.nav` so it follows them across devices.
 *
 * This is display only. Roles decide what a person may open (lib/admin/permissions); applyPrefs
 * runs after that and can only take entries away or move them, never add one. A hidden page stays
 * reachable by Cmd-K and by its URL.
 *
 * Keys are the place keys from lib/admin/nav.ts. A key that no place has any more is ignored, so
 * renaming one shows it again rather than hiding it by mistake.
 *
 * Version 2 (ADR 0021) is `{ v: 2, hidden, order }` with place keys. A row written before it holds
 * the keys of the old 20-entry sidebar; parsePrefs reads it through migratePrefs and the next save
 * writes version 2. Nothing rewrites rows on the database.
 */
export type NavPrefs = { hidden: string[]; order: string[] };

/** the version savePrefs writes; a row without it is from the old sidebar */
export const PREFS_VERSION = 2;

export const DEFAULT_PREFS: NavPrefs = Object.freeze({ hidden: [], order: [] }) as unknown as NavPrefs;

const KEY = /^[a-z][a-z0-9-]{0,23}$/;
// far above the ~20 entries the sidebar has; keeps a tampered row small
const MAX_KEYS = 64;

function keyList(v: unknown): string[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  return [...new Set(v.filter((k): k is string => typeof k === "string" && KEY.test(k)))].slice(0, MAX_KEYS);
}

/** keeps only well-formed key lists; anything it cannot read falls back to the defaults and never throws */
export function cleanPrefs(raw: unknown): NavPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_PREFS;
  const r = raw as Record<string, unknown>;
  const hidden = keyList(r.hidden);
  const order = keyList(r.order);
  if (!hidden || !order) return DEFAULT_PREFS;
  return { hidden, order };
}

/** what savePrefs writes to `admin_prefs.nav` */
export function storedPrefs(p: NavPrefs): NavPrefs & { v: number } {
  return { v: PREFS_VERSION, ...cleanPrefs(p) };
}

/**
 * The old sidebar's choices as places (ADR 0021). A place is hidden when every one of its pages
 * the role may open was hidden; without a role, every page of it counts. The order keeps the first
 * time each place appears. Keys of pages that left the sidebar (SAV, Journal, Réglages) drop out.
 */
export function migratePrefs(old: NavPrefs, role?: Role): NavPrefs {
  const hid = new Set(old.hidden);
  const hidden = PLACE_KEYS.filter((k) => {
    const pages = placePagesFor(k, role);
    return pages.length > 0 && pages.every((pg) => hid.has(pg));
  });
  const order = [...new Set(old.order.flatMap((k) => PLACE_OF[k] ?? []))];
  return hidden.length || order.length ? { hidden, order } : DEFAULT_PREFS;
}

/** reads `admin_prefs.nav` for a person of this role; an old row is migrated, nothing ever throws */
export function parsePrefs(raw: unknown, role?: Role): NavPrefs {
  const p = cleanPrefs(raw);
  if (p === DEFAULT_PREFS) return p;
  return (raw as { v?: unknown }).v === PREFS_VERSION ? p : migratePrefs(p, role);
}

export type Sidebar = { primary: NavItem[]; more: NavGroup[] };

function arrange(items: NavItem[], prefs: NavPrefs, current: string | null): NavItem[] {
  const hidden = new Set(prefs.hidden);
  const rank = new Map(prefs.order.map((k, i) => [k, i]));
  const kept = items.flatMap((i) => {
    if (!hidden.has(i.key)) return [i];
    // the page the person is on never vanishes from under them: shown muted while it is open
    return i.href === current ? [{ ...i, muted: true as const }] : [];
  });
  // stable sort: placed entries first, by the person's order; the rest keep the default order
  return kept
    .map((i, n) => ({ i, n, r: rank.get(i.key) ?? Infinity }))
    .sort((a, b) => a.r - b.r || a.n - b.n)
    .map((x) => x.i);
}

/** the sidebar after a person's choices; `current` is the href of the page that is open */
export function applyPrefs(s: Sidebar, prefs: NavPrefs, current: string | null): Sidebar {
  if (prefs.hidden.length === 0 && prefs.order.length === 0) return s;
  return {
    primary: arrange(s.primary, prefs, current),
    more: s.more.map((g) => ({ ...g, items: arrange(g.items, prefs, current) })).filter((g) => g.items.length > 0),
  };
}

/** hides an entry, or shows it again */
export function hideToggle(p: NavPrefs, key: string): NavPrefs {
  const hidden = p.hidden.includes(key) ? p.hidden.filter((k) => k !== key) : [...p.hidden, key];
  return { ...p, hidden };
}

/**
 * Writes one section's whole order (after a drag). Other sections' keys keep their place in the
 * list, so dragging in Ventes never moves anything in Atelier.
 */
export function setSectionOrder(p: NavPrefs, section: string[]): NavPrefs {
  const mine = new Set(section);
  return { ...p, order: [...p.order.filter((k) => !mine.has(k)), ...section] };
}

/**
 * Moves `key` one step (`-1` up, `1` down) inside its section, for the keyboard. `section` is the
 * section's keys in the order the person sees now.
 */
export function moveKey(p: NavPrefs, section: string[], key: string, by: -1 | 1): NavPrefs {
  const at = section.indexOf(key);
  const to = at + by;
  if (at < 0 || to < 0 || to >= section.length) return p;
  const next = [...section];
  [next[at], next[to]] = [next[to], next[at]];
  return setSectionOrder(p, next);
}
