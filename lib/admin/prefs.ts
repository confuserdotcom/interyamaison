import { type NavEntry, type NavItem, type Sidebar, isGroup } from "@/lib/admin/nav";

/**
 * A person's own sidebar (CON-91, ADR 0007): which entries they hid and the order they put them
 * in. Stored in `admin_prefs.nav` so it follows them across devices.
 *
 * This is display only. Roles decide what a person may open (lib/admin/permissions); applyPrefs
 * runs after that and can only take entries away or move them, never add one. A hidden page stays
 * reachable by Cmd-K and by its URL.
 *
 * Keys are the entry keys from lib/admin/nav.ts. A key that no entry has any more is ignored, so
 * renaming an entry shows it again rather than hiding it by mistake.
 */
export type NavPrefs = { hidden: string[]; order: string[] };

export const DEFAULT_PREFS: NavPrefs = Object.freeze({ hidden: [], order: [] }) as unknown as NavPrefs;

const KEY = /^[a-z][a-z0-9-]{0,23}$/;
// far above the ~20 entries the sidebar has; keeps a tampered row small
const MAX_KEYS = 64;

function keyList(v: unknown): string[] | null {
  if (v === undefined) return [];
  if (!Array.isArray(v)) return null;
  return [...new Set(v.filter((k): k is string => typeof k === "string" && KEY.test(k)))].slice(0, MAX_KEYS);
}

/** reads `admin_prefs.nav`; anything it cannot read falls back to the defaults and never throws */
export function parsePrefs(raw: unknown): NavPrefs {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return DEFAULT_PREFS;
  const r = raw as Record<string, unknown>;
  const hidden = keyList(r.hidden);
  const order = keyList(r.order);
  if (!hidden || !order) return DEFAULT_PREFS;
  return { hidden, order };
}

function arrange(items: NavItem[], prefs: NavPrefs): NavItem[] {
  const rank = new Map(prefs.order.map((k, i) => [k, i]));
  // stable sort: placed entries first, by the person's order; the rest keep the default order
  return items
    .map((i, n) => ({ i, n, r: rank.get(i.key) ?? Infinity }))
    .sort((a, b) => a.r - b.r || a.n - b.n)
    .map((x) => x.i);
}

/** the sidebar after a person's choices; `current` is the href of the page that is open */
export function applyPrefs(s: Sidebar, prefs: NavPrefs, current: string | null): Sidebar {
  if (prefs.hidden.length === 0 && prefs.order.length === 0) return s;
  const hidden = new Set(prefs.hidden);
  const shown = (items: NavItem[]) =>
    items.flatMap((i) => {
      if (!hidden.has(i.key)) return [i];
      // the page the person is on never vanishes from under them: shown muted while it is open
      return i.href === current ? [{ ...i, muted: true as const }] : [];
    });
  const list = (entries: NavEntry[]) => {
    // pages change places among themselves; a group keeps its row, since only pages can be moved
    const pages = arrange(entries.filter((e): e is NavItem => !isGroup(e)), prefs);
    return entries.flatMap((e): NavEntry[] => {
      if (!isGroup(e)) return shown([pages.shift()!]);
      const items = shown(arrange(e.items, prefs));
      return items.length ? [{ ...e, items }] : [];
    });
  };
  return { top: list(s.top), rest: list(s.rest), account: shown(arrange(s.account, prefs)) };
}

/** hides an entry, or shows it again */
export function hideToggle(p: NavPrefs, key: string): NavPrefs {
  const hidden = p.hidden.includes(key) ? p.hidden.filter((k) => k !== key) : [...p.hidden, key];
  return { ...p, hidden };
}

/**
 * Writes one section's whole order (after a drag). Other sections' keys keep their place in the
 * list, so dragging in Stock never moves anything in Atelier.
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
