/**
 * The admin's places (decision D3 in docs/specs/2026-12-15-admin-ux-review.md, ADR 0021). Pure
 * data: the components map icon names to icons.
 *
 * The sidebar has nine places named after the work. A place is one page or a group of pages that
 * folds. After-sales, Journal and Settings live in the account menu. Every place a role may open is
 * in exactly one of those lists; places it can't use are left out, never greyed (D5).
 */
import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

export type Icon =
  | "house" | "inbox" | "file-text" | "package" | "hammer" | "truck" | "calendar" | "boxes" | "clipboard-list"
  | "factory" | "users" | "tag" | "store" | "chart" | "settings" | "search" | "menu" | "receipt" | "life-buoy" | "newspaper"
  | "percent" | "ticket-percent" | "circle-help"
  // group icons, shown alone on the folded rail (CON-94)
  | "wrench" | "warehouse" | "library" | "wallet";
/** soon: the page is not built yet; the entry stays out of every list until it is */
/** key: the entry's stable slug, stored in admin_prefs when a person hides or moves it (CON-91); never rename one */
/** muted: set by applyPrefs on the current page when the person hid its entry (lib/admin/prefs.ts) */
export type NavItem = { key: string; href: string; label: string; en: string; icon: Icon; cap?: Cap | Cap[]; also?: string[]; soon?: true; muted?: true };
/** key: a short slug, stored in the adm-ui cookie when the section is folded (ADR 0007); never rename one */
/** icon: the section's own icon on the folded rail, never one of its entries' icons (CON-94) */
/** open: starts unfolded for this role; every other group starts folded (ADR 0021) */
/** tabs: the frame draws the group's pages as tabs; Stock and Catalogue pages draw their own */
export type NavGroup = { key: string; label: string; en: string; icon: Icon; items: NavItem[]; open?: true; tabs?: true };
/** one row of the sidebar: a page, or a group of pages */
export type NavEntry = NavItem | NavGroup;
/** top: the day's work; rest: below the divider; account: in the account menu */
export type Sidebar = { top: NavEntry[]; rest: NavEntry[]; account: NavItem[] };
export const isGroup = (e: NavEntry): e is NavGroup => "items" in e;

const P = {
  today: { href: "/admin", label: "Aujourd'hui", en: "Today", icon: "house" },
  inbox: { href: "/admin/requests", label: "Boîte de réception", en: "Inbox", icon: "inbox", cap: "sales.read", also: ["/admin/demandes"] },
  orders: { href: "/admin/orders", label: "Commandes", en: "Orders", icon: "package", cap: "sales.read", also: ["/admin/commandes"] },
  clients: { href: "/admin/clients", label: "Clients", en: "Clients", icon: "users", cap: "sales.read", also: ["/admin/reviews"] },
  quotes: { href: "/admin/quotes", label: "Devis", en: "Quotes", icon: "file-text", cap: "sales.read" },
  invoices: { href: "/admin/invoices", label: "Factures", en: "Invoices", icon: "receipt", cap: "invoices.read" },
  sav: { href: "/admin/sav", label: "SAV", en: "After-sales", icon: "life-buoy", cap: "sales.read" },
  production: { href: "/admin/production", label: "Production", en: "Production", icon: "hammer", cap: "production.work" },
  deliveries: { href: "/admin/deliveries", label: "Livraisons", en: "Deliveries", icon: "truck", cap: "deliveries.read" },
  calendar: { href: "/admin/calendar", label: "Agenda", en: "Calendar", icon: "calendar", also: ["/admin/visits"] },
  stock: { href: "/admin/stock", label: "Matériaux", en: "Materials", icon: "boxes", cap: "stock.read" },
  purchases: { href: "/admin/stock/commandes", label: "Achats", en: "Purchases", icon: "clipboard-list", cap: ["purchasing.read", "stock.move"] },
  suppliers: { href: "/admin/stock/suppliers", label: "Fournisseurs", en: "Suppliers", icon: "factory", cap: "purchasing.read" },
  products: { href: "/admin/produits", label: "Produits", en: "Products", icon: "tag", cap: "sales.read" },
  shop: { href: "/admin/boutique", label: "Boutique", en: "Shop", icon: "store", cap: "catalogue.write" },
  journal: { href: "/admin/journal", label: "Journal", en: "Journal", icon: "newspaper", cap: "catalogue.write" },
  // Prix: Tarifs (CON-78) and Promotions (CON-80). Owner and manager run promotions; the accountant reads them and their results.
  prices: { href: "/admin/boutique/prix", label: "Tarifs", en: "Prices", icon: "percent", cap: "catalogue.write" },
  promotions: { href: "/admin/boutique/promotions", label: "Promos", en: "Promotions", icon: "ticket-percent", cap: ["catalogue.write", "reports.read"] },
  dashboard: { href: "/admin/dashboard", label: "Tableau de bord", en: "Dashboard", icon: "chart", cap: "reports.read" },
  // every role: the help is for everyone (CON-310)
  help: { href: "/admin/aide", label: "Aide", en: "Help", icon: "circle-help" },
  settings: { href: "/admin/settings", label: "Réglages", en: "Settings", icon: "settings", cap: ["automations", "users.manage", "company.manage", "invoices.write"] },
} satisfies Record<string, Omit<NavItem, "key">>;

type Key = keyof typeof P;

const item = (k: Key): NavItem => ({ key: k, ...(P[k] as Omit<NavItem, "key">) });

/** what each role reaches for most: the phone's bottom bar */
const PRIMARY: Record<Role, Key[]> = {
  owner: ["today", "inbox", "orders", "clients"],
  manager: ["today", "inbox", "orders", "clients"],
  staff: ["today", "inbox", "orders", "clients"],
  artisan: ["today", "production", "deliveries", "stock"],
  accountant: ["today", "orders", "invoices", "dashboard"],
};

type Group = { key: string; label: string; en: string; icon: Icon; keys: Key[]; open?: Role[]; tabs?: true };

const TOP: (Key | Group)[] = [
  "today", "inbox", "quotes", "orders",
  { key: "atelier", label: "Atelier", en: "Workshop", icon: "wrench", keys: ["production", "deliveries", "calendar"], open: ["artisan"], tabs: true },
  "clients",
];
const REST: (Key | Group)[] = [
  { key: "stock", label: "Stock", en: "Stock", icon: "warehouse", keys: ["stock", "purchases", "suppliers"] },
  { key: "catalogue", label: "Catalogue", en: "Catalogue", icon: "library", keys: ["products", "shop", "prices", "promotions"] },
  { key: "finances", label: "Finances", en: "Finances", icon: "wallet", keys: ["invoices", "dashboard"], tabs: true },
];
const ACCOUNT: Key[] = ["sav", "journal", "settings", "help"];

const allowed = (i: NavItem, role: Role) => !i.soon && (!i.cap || [i.cap].flat().some((c) => can(role, c)));

/** every place the role may open */
export function placesFor(role: Role): NavItem[] {
  return (Object.keys(P) as Key[]).map(item).filter((i) => allowed(i, role));
}

export function primaryFor(role: Role): NavItem[] {
  return PRIMARY[role].map(item).filter((i) => allowed(i, role));
}

/** the role's sidebar and account entries, before the person's own choices (lib/admin/prefs.ts) */
export function sidebarFor(role: Role): Sidebar {
  const open = (keys: Key[]) => keys.map(item).filter((i) => allowed(i, role));
  const entries = (list: (Key | Group)[]) =>
    list.flatMap((e): NavEntry[] => {
      if (typeof e === "string") return open([e]);
      const items = open(e.keys);
      // a group of one is only an extra click: show the page itself
      if (items.length < 2) return items;
      const { key, label, en, icon } = e;
      return [{ key, label, en, icon, items, ...(e.open?.includes(role) ? { open: true as const } : {}), ...(e.tabs ? { tabs: true as const } : {}) }];
    });
  return { top: entries(TOP), rest: entries(REST), account: open(ACCOUNT) };
}

/** the group whose tabs go on top of this page: only on its pages themselves, never on a record inside one */
export const tabsAt = (s: Sidebar, path: string): NavGroup | null =>
  [...s.top, ...s.rest].filter(isGroup).find((g) => g.tabs && g.items.some((i) => i.href === path)) ?? null;

/** every page of a sidebar, in the order it shows them */
export const pagesOf = (s: Sidebar): NavItem[] => [...s.top, ...s.rest, ...s.account].flatMap((e) => (isGroup(e) ? e.items : [e]));

export const MENU: NavItem = { key: "menu", href: "/admin/menu", label: "Plus", en: "More", icon: "menu" };

/** the phone's bottom bar: the four primaries, then Plus */
export function phoneBarFor(role: Role): NavItem[] {
  return [...primaryFor(role), MENU];
}

/** the place a path belongs to: the deepest href (or extra path) containing it; home only on itself */
export function currentHref(path: string, items: NavItem[]): string | null {
  let best: { href: string; len: number } | null = null;
  for (const i of items) {
    for (const p of [i.href, ...(i.also ?? [])]) {
      const hit = p === "/admin" ? path === "/admin" : path === p || path.startsWith(p + "/");
      if (hit && (!best || p.length > best.len)) best = { href: i.href, len: p.length };
    }
  }
  return best?.href ?? null;
}
