/**
 * The admin's places (spec 2026-12-03-admin-redesign §7). Pure data: the components map icon
 * names to icons.
 *
 * Every role sees four primary entries first (desk sidebar top, phone bottom bar), then "Plus":
 * every other place it may open, grouped by job. Nothing is hidden behind another entry: a place
 * the role may open is either primary or listed in Plus. Places a role can't use are left out,
 * never greyed: each place names the capabilities that open it (D5).
 *
 * Until the merged Inbox (CON-41) and Orders (CON-42) lists ship, "Boîte de réception" opens the
 * requests list and "Commandes" the orders list; quotes, production and deliveries stay in Plus.
 */
import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

export type Icon =
  | "house" | "inbox" | "file-text" | "package" | "hammer" | "truck" | "calendar" | "boxes" | "clipboard-list"
  | "factory" | "users" | "tag" | "store" | "chart" | "settings" | "search" | "menu" | "receipt" | "life-buoy" | "newspaper"
  | "percent" | "ticket-percent"
  // section icons, shown alone on the folded rail (CON-94)
  | "shopping-bag" | "wrench" | "badge-percent" | "warehouse" | "library" | "gauge";
/** soon: the page is not built yet; the entry stays out of every list until it is */
/** key: the entry's stable slug, stored in admin_prefs when a person hides or moves it (CON-91); never rename one */
/** muted: set by applyPrefs on the current page when the person hid its entry (lib/admin/prefs.ts) */
export type NavItem = { key: string; href: string; label: string; en: string; icon: Icon; cap?: Cap | Cap[]; also?: string[]; soon?: true; muted?: true };
/** key: a short slug, stored in the adm-ui cookie when the section is folded (ADR 0007); never rename one */
/** icon: the section's own icon on the folded rail, never one of its entries' icons (CON-94) */
export type NavGroup = { key: string; label: string; en: string; icon: Icon; items: NavItem[] };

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
  promotions: { href: "/admin/boutique/promotions", label: "Promotions", en: "Promotions", icon: "ticket-percent", cap: ["catalogue.write", "reports.read"] },
  dashboard: { href: "/admin/dashboard", label: "Tableau de bord", en: "Dashboard", icon: "chart", cap: "reports.read" },
  settings: { href: "/admin/settings", label: "Réglages", en: "Settings", icon: "settings", cap: ["automations", "users.manage", "company.manage", "invoices.write"] },
} satisfies Record<string, Omit<NavItem, "key">>;

type Key = keyof typeof P;

const item = (k: Key): NavItem => ({ key: k, ...(P[k] as Omit<NavItem, "key">) });

/** what each role reaches for most; the first four entries everywhere */
const PRIMARY: Record<Role, Key[]> = {
  owner: ["today", "inbox", "orders", "clients"],
  manager: ["today", "inbox", "orders", "clients"],
  staff: ["today", "inbox", "orders", "clients"],
  artisan: ["today", "production", "deliveries", "stock"],
  accountant: ["today", "orders", "invoices", "dashboard"],
};

/** Plus, in this order; a role's primaries and the places it can't open drop out */
const MORE: { key: string; label: string; en: string; icon: Icon; keys: Key[] }[] = [
  { key: "ventes", label: "Ventes", en: "Sales", icon: "shopping-bag", keys: ["inbox", "orders", "clients", "quotes", "invoices", "sav"] },
  { key: "atelier", label: "Atelier", en: "Workshop", icon: "wrench", keys: ["production", "deliveries", "calendar"] },
  { key: "prix", label: "Prix", en: "Pricing", icon: "badge-percent", keys: ["prices", "promotions"] },
  { key: "stock", label: "Stock", en: "Stock", icon: "warehouse", keys: ["stock", "purchases", "suppliers"] },
  { key: "catalogue", label: "Catalogue", en: "Catalogue", icon: "library", keys: ["products", "shop", "journal"] },
  { key: "pilotage", label: "Pilotage", en: "Running the atelier", icon: "gauge", keys: ["dashboard", "settings"] },
];

const allowed = (i: NavItem, role: Role) => !i.soon && (!i.cap || [i.cap].flat().some((c) => can(role, c)));

/** every place the role may open */
export function placesFor(role: Role): NavItem[] {
  return (Object.keys(P) as Key[]).map(item).filter((i) => allowed(i, role));
}

export function primaryFor(role: Role): NavItem[] {
  return PRIMARY[role].map(item).filter((i) => allowed(i, role));
}

export function moreFor(role: Role): NavGroup[] {
  const first = new Set<Key>(PRIMARY[role]);
  return MORE.map((g) => ({
    key: g.key,
    label: g.label,
    en: g.en,
    icon: g.icon,
    items: g.keys.filter((k) => !first.has(k)).map(item).filter((i) => allowed(i, role)),
  })).filter((g) => g.items.length > 0);
}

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
