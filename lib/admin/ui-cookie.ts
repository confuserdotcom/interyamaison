import { z } from "zod";

/**
 * The admin's comfort settings for this device (ADR 0007): the folded rail, the folded sidebar
 * sections, and the last layout used on each list page. One cookie, read by the server, so the
 * first paint already has the sidebar at the right width and the list in the right layout.
 *
 * Every read goes through parseUi: a missing, old or tampered value falls back to the defaults
 * part by part and never throws. Nothing here grants or removes access; it is only display.
 */
export const UI_COOKIE = "adm-ui";

export const LAYOUTS = ["list", "board", "cards"] as const;
export type Layout = (typeof LAYOUTS)[number];
/** closed and open: the sidebar groups this person folded or unfolded; a group in neither list starts as its role says */
export type Ui = { rail: boolean; closed: string[]; open: string[]; views: Record<string, Layout> };

export const DEFAULT_UI: Ui = Object.freeze({ rail: false, closed: [], open: [], views: {} }) as Ui;

// keys are short slugs (section keys, page keys from lib/admin/nav.ts); the caps keep the cookie under 1 KB
const KEY = z.string().regex(/^[a-z][a-z0-9-]{0,23}$/);
const MAX_KEYS = 20;

const loose = z.object({ rail: z.unknown(), closed: z.unknown(), open: z.unknown(), views: z.unknown() }).partial();

export function parseUi(raw: string | undefined): Ui {
  if (!raw) return DEFAULT_UI;
  let data: unknown;
  try {
    data = JSON.parse(decodeURIComponent(raw));
  } catch {
    return DEFAULT_UI;
  }
  const top = loose.safeParse(data);
  if (!top.success || Array.isArray(data)) return DEFAULT_UI;
  const { rail, closed, open, views } = top.data;
  if (rail !== undefined && typeof rail !== "boolean") return DEFAULT_UI;
  const keys = (l: unknown) => (Array.isArray(l) ? [...new Set(l.filter((k): k is string => KEY.safeParse(k).success))].slice(0, MAX_KEYS) : []);
  const v: Record<string, Layout> = {};
  if (views && typeof views === "object" && !Array.isArray(views)) {
    for (const [k, l] of Object.entries(views).slice(0, MAX_KEYS)) {
      if (KEY.safeParse(k).success && (LAYOUTS as readonly unknown[]).includes(l)) v[k] = l as Layout;
    }
  }
  return { rail: rail === true, closed: keys(closed), open: keys(open), views: v };
}

/** the Set-Cookie / document.cookie string; encodeURIComponent keeps quotes and commas out of the value */
export function uiCookie(ui: Ui): string {
  return `${UI_COOKIE}=${encodeURIComponent(JSON.stringify(ui))}; Path=/admin; Max-Age=31536000; SameSite=Lax`;
}

/** whether a group shows its entries: what the person chose, else how it starts */
export const isOpen = (ui: Ui, key: string, starts: boolean): boolean => ui.open.includes(key) || (starts && !ui.closed.includes(key));

export function setSection(ui: Ui, key: string, open: boolean): Ui {
  const without = (l: string[]) => l.filter((k) => k !== key);
  return { ...ui, closed: open ? without(ui.closed) : [...without(ui.closed), key], open: open ? [...without(ui.open), key] : without(ui.open) };
}

export const withRail = (ui: Ui, rail: boolean): Ui => ({ ...ui, rail });

export const withLayout = (ui: Ui, page: string, layout: Layout): Ui => ({ ...ui, views: { ...ui.views, [page]: layout } });
