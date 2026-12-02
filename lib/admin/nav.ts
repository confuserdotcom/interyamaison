/**
 * The admin's places, grouped by job (D23). Pure data: the components map icon names to icons.
 * Places a role can't use are left out, never greyed: each place names the capabilities that open it (D5).
 */
import { type Cap, type Role, can } from "@/lib/admin/permissions/matrix";

export type Icon =
  | "house" | "inbox" | "file-text" | "package" | "hammer" | "truck" | "calendar" | "boxes" | "clipboard-list"
  | "factory" | "users" | "tag" | "store" | "chart" | "settings" | "search" | "menu" | "receipt" | "life-buoy" | "newspaper";
export type NavItem = { href: string; label: string; icon: Icon; cap?: Cap | Cap[]; also?: string[] };
export type NavGroup = { label: string | null; items: NavItem[] };

const GROUPS: NavGroup[] = [
  { label: null, items: [{ href: "/admin", label: "Aujourd'hui", icon: "house" }] },
  {
    label: "Ventes",
    items: [
      { href: "/admin/requests", label: "Demandes", icon: "inbox", cap: "sales.read", also: ["/admin/demandes"] },
      { href: "/admin/quotes", label: "Devis", icon: "file-text", cap: "sales.read" },
      { href: "/admin/orders", label: "Commandes", icon: "package", cap: "sales.read", also: ["/admin/commandes"] },
      { href: "/admin/invoices", label: "Factures", icon: "receipt", cap: "invoices.read" },
      { href: "/admin/sav", label: "SAV", icon: "life-buoy", cap: "sales.read" },
    ],
  },
  {
    label: "Atelier",
    items: [
      { href: "/admin/production", label: "Production", icon: "hammer", cap: "production.work" },
      { href: "/admin/deliveries", label: "Livraisons", icon: "truck", cap: "deliveries.read" },
      { href: "/admin/calendar", label: "Agenda", icon: "calendar", also: ["/admin/visits"] },
    ],
  },
  {
    label: "Stock",
    items: [
      { href: "/admin/stock", label: "Matériaux", icon: "boxes", cap: "stock.read" },
      { href: "/admin/stock/commandes", label: "Achats", icon: "clipboard-list", cap: ["purchasing.read", "stock.move"] },
      { href: "/admin/stock/suppliers", label: "Fournisseurs", icon: "factory", cap: "purchasing.read" },
    ],
  },
  { label: null, items: [{ href: "/admin/clients", label: "Clients", icon: "users", cap: "sales.read", also: ["/admin/reviews"] }] },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/produits", label: "Produits", icon: "tag", cap: "sales.read" },
      { href: "/admin/boutique", label: "Boutique", icon: "store", cap: "catalogue.write" },
      { href: "/admin/journal", label: "Journal", icon: "newspaper", cap: "catalogue.write" },
    ],
  },
  {
    label: null,
    items: [
      { href: "/admin/dashboard", label: "Tableau de bord", icon: "chart", cap: "reports.read" },
      { href: "/admin/settings", label: "Réglages", icon: "settings", cap: ["automations", "users.manage", "company.manage", "invoices.write"] },
    ],
  },
];

const allowed = (i: NavItem, role: Role) => !i.cap || [i.cap].flat().some((c) => can(role, c));

export function groupsFor(role: Role): NavGroup[] {
  return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, role)) })).filter((g) => g.items.length > 0);
}

const MENU: NavItem = { href: "/admin/menu", label: "Plus", icon: "menu" };
const SEARCH: NavItem = { href: "/admin/search", label: "Rechercher", icon: "search" };

/** the five slots of the phone bar: what each role reaches for most, then Plus */
const BAR: Record<Role, string[]> = {
  owner: ["/admin", "/admin/requests", "/admin/orders", SEARCH.href],
  manager: ["/admin", "/admin/requests", "/admin/orders", SEARCH.href],
  staff: ["/admin", "/admin/requests", "/admin/orders", "/admin/deliveries"],
  artisan: ["/admin", "/admin/production", "/admin/deliveries", "/admin/stock"],
  accountant: ["/admin", "/admin/orders", "/admin/dashboard", SEARCH.href],
};

export function phoneBarFor(role: Role): NavItem[] {
  const all = [...GROUPS.flatMap((g) => g.items), SEARCH];
  return [...BAR[role].map((h) => all.find((i) => i.href === h)!), MENU];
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
