/**
 * The admin's places (ADR 0021, spec 2026-12-15-admin-ux-review D3). Pure data: the components map
 * icon names to icons.
 *
 * Two layers:
 * - Pages: every admin page with its URL and the capabilities that open it (`pagesFor`). Cmd-K,
 *   the "g then a letter" keys and the current-page match work on pages.
 * - Places: what the sidebar shows, nine of them named after the work. A place groups pages; the
 *   sidebar links it to its first page the role may open, and a place with more than one page
 *   shows them as tabs (`tabsFor`). No URL changed when places came in, so bookmarks and saved
 *   views keep working (ADR 0021).
 *
 * A role sees a place when it may open at least one of its pages, and a tab only when it may open
 * that page. Places a role can't use are left out, never greyed (D5 of the 2026-12-03 spec).
 * SAV, Journal and Réglages are in the account menu (`accountFor`) and in Cmd-K, not the sidebar.
 */
import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

export type Icon =
  | "house" | "inbox" | "file-text" | "package" | "hammer" | "truck" | "calendar" | "boxes" | "clipboard-list"
  | "factory" | "users" | "tag" | "store" | "chart" | "settings" | "search" | "menu" | "receipt" | "life-buoy" | "newspaper"
  | "percent" | "ticket-percent"
  // the Gestion section's own icon on the folded rail (CON-94)
  | "briefcase";
/** soon: the page is not built yet; the entry stays out of every list until it is */
/** key: the entry's stable slug, stored in admin_prefs when a person hides or moves it (CON-91); never rename one */
/** muted: set by applyPrefs on the current page when the person hid its entry (lib/admin/prefs.ts) */
/** tabs: a place's pages the role may open, in order; the place's href is the first one's */
export type NavItem = {
  key: string;
  href: string;
  label: string;
  en: string;
  icon: Icon;
  cap?: Cap | Cap[];
  also?: string[];
  soon?: true;
  muted?: true;
  tabs?: NavItem[];
};
/** key: a short slug, stored in the adm-ui cookie when the section is folded (ADR 0007); never rename one */
/** icon: the section's own icon on the folded rail, never one of its entries' icons (CON-94) */
export type NavGroup = { key: string; label: string; en: string; icon: Icon; items: NavItem[] };

const P = {
  today: { href: "/admin", label: "Aujourd'hui", en: "Today", icon: "house" },
  inbox: { href: "/admin/requests", label: "Boîte de réception", en: "Inbox", icon: "inbox", cap: "sales.read", also: ["/admin/demandes", "/admin/reviews"] },
  orders: { href: "/admin/orders", label: "Commandes", en: "Orders", icon: "package", cap: "sales.read", also: ["/admin/commandes"] },
  clients: { href: "/admin/clients", label: "Clients", en: "Clients", icon: "users", cap: "sales.read" },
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
  // Tarifs (CON-78) and Promotions (CON-80). Owner and manager run promotions; the accountant reads them and their results.
  prices: { href: "/admin/boutique/prix", label: "Tarifs", en: "Prices", icon: "percent", cap: "catalogue.write" },
  promotions: { href: "/admin/boutique/promotions", label: "Promotions", en: "Promotions", icon: "ticket-percent", cap: ["catalogue.write", "reports.read"] },
  dashboard: { href: "/admin/dashboard", label: "Tableau de bord", en: "Dashboard", icon: "chart", cap: "reports.read" },
  settings: { href: "/admin/settings", label: "Réglages", en: "Settings", icon: "settings", cap: ["automations", "users.manage", "company.manage", "invoices.write"] },
} satisfies Record<string, Omit<NavItem, "key">>;

export type PageKey = keyof typeof P;

const page = (k: PageKey): NavItem => ({ key: k, ...(P[k] as Omit<NavItem, "key">) });

/** the nine places, in sidebar order; `pages` are their tabs. Keys are stored in admin_prefs: never rename one */
const PLACES = {
  today: { label: "Aujourd'hui", en: "Today", icon: "house", pages: ["today"] },
  inbox: { label: "Boîte", en: "Inbox", icon: "inbox", pages: ["inbox"] },
  quotes: { label: "Devis", en: "Quotes", icon: "file-text", pages: ["quotes"] },
  orders: { label: "Commandes", en: "Orders", icon: "package", pages: ["orders"] },
  atelier: { label: "Atelier", en: "Workshop", icon: "hammer", pages: ["production", "deliveries", "calendar"] },
  clients: { label: "Clients", en: "Clients", icon: "users", pages: ["clients"] },
  stock: { label: "Stock", en: "Stock", icon: "boxes", pages: ["stock", "purchases", "suppliers"] },
  catalogue: { label: "Catalogue", en: "Catalogue", icon: "tag", pages: ["products", "shop", "prices", "promotions"] },
  finances: { label: "Finances", en: "Finances", icon: "receipt", pages: ["invoices", "dashboard"] },
} satisfies Record<string, { label: string; en: string; icon: Icon; pages: PageKey[] }>;

export type PlaceKey = keyof typeof PLACES;

/** the daily places, at the top of the sidebar */
const DAILY: PlaceKey[] = ["today", "inbox", "quotes", "orders", "atelier", "clients"];
/** after a divider: one section that folds, one icon on the rail */
const GESTION = { key: "gestion", label: "Gestion", en: "Management", icon: "briefcase" as Icon, places: ["stock", "catalogue", "finances"] as PlaceKey[] };
/** the account menu: pages used now and then */
const ACCOUNT: PageKey[] = ["sav", "journal", "settings"];

/** the four places on the phone's bottom bar, before "Plus"; fewer when the role may open fewer */
const PHONE: Record<Role, PlaceKey[]> = {
  owner: ["today", "inbox", "orders", "clients"],
  manager: ["today", "inbox", "orders", "clients"],
  staff: ["today", "inbox", "orders", "clients"],
  artisan: ["today", "atelier", "stock"],
  accountant: ["today", "orders", "clients", "finances"],
};

const allowed = (i: NavItem, role: Role) => !i.soon && (!i.cap || [i.cap].flat().some((c) => can(role, c)));

/** every page the role may open: Cmd-K, the "g" keys and the current-page match use this */
export function pagesFor(role: Role): NavItem[] {
  return (Object.keys(P) as PageKey[]).map(page).filter((i) => allowed(i, role));
}

/** a place for this role, or null when it may open none of its pages */
function place(k: PlaceKey, role: Role): NavItem | null {
  const p = PLACES[k];
  const tabs = (p.pages as PageKey[]).map(page).filter((i) => allowed(i, role));
  if (!tabs.length) return null;
  return { key: k, href: tabs[0].href, label: p.label, en: p.en, icon: p.icon, tabs };
}

const places = (keys: PlaceKey[], role: Role) => keys.flatMap((k) => place(k, role) ?? []);

/** the top of the sidebar: the daily places the role may open */
export function primaryFor(role: Role): NavItem[] {
  return places(DAILY, role);
}

/** the folding section(s) under the divider; empty sections drop out */
export function moreFor(role: Role): NavGroup[] {
  const items = places(GESTION.places, role);
  return items.length ? [{ key: GESTION.key, label: GESTION.label, en: GESTION.en, icon: GESTION.icon, items }] : [];
}

/** every place the role may open, in sidebar order */
export function sidebarPlacesFor(role: Role): NavItem[] {
  return [...primaryFor(role), ...moreFor(role).flatMap((g) => g.items)];
}

/** SAV, Journal, Réglages: in the account menu, for the roles that may open them */
export function accountFor(role: Role): NavItem[] {
  return ACCOUNT.map(page).filter((i) => allowed(i, role));
}

export const MENU: NavItem = { key: "menu", href: "/admin/menu", label: "Plus", en: "More", icon: "menu" };

/** the phone's bottom bar: the role's places, then Plus */
export function phoneBarFor(role: Role): NavItem[] {
  return [...places(PHONE[role], role), MENU];
}

/** the page a path belongs to: the deepest href (or extra path) containing it; home only on itself */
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

/** the place holding a path, with the tab that is open; null on a page outside the sidebar (SAV, Réglages, ...) */
export function placeAt(path: string, role: Role): { place: NavItem; tab: string } | null {
  const tab = currentHref(path, pagesFor(role));
  if (!tab) return null;
  const p = sidebarPlacesFor(role).find((pl) => pl.tabs?.some((t) => t.href === tab));
  return p ? { place: p, tab } : null;
}

/** which place each page sits in: the prefs migration reads it (lib/admin/prefs.ts, ADR 0021) */
export const PLACE_OF: Readonly<Record<string, PlaceKey>> = Object.fromEntries(
  (Object.entries(PLACES) as [PlaceKey, { pages: PageKey[] }][]).flatMap(([k, p]) => p.pages.map((pg) => [pg, k])),
);

/** a place's pages, those the role may open when a role is given (the prefs migration asks "did they hide all of them?") */
export function placePagesFor(k: PlaceKey, role?: Role): PageKey[] {
  return (PLACES[k].pages as PageKey[]).filter((pg) => !role || allowed(page(pg), role));
}

export const PLACE_KEYS = Object.keys(PLACES) as PlaceKey[];
