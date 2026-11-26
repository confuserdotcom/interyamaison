/**
 * The admin's places, grouped by job (D23). Pure data: the components map icon names to icons.
 * Places a role can't use are left out, never greyed. Roles grow in A1 (owner, artisan, accountant).
 */
import type { Role } from "@/lib/auth/access";

export type Icon =
  | "house" | "inbox" | "file-text" | "package" | "hammer" | "truck" | "calendar" | "boxes" | "clipboard-list"
  | "factory" | "users" | "tag" | "store" | "chart" | "settings" | "search" | "menu";
export type NavItem = { href: string; label: string; icon: Icon; manager?: boolean; also?: string[] };
export type NavGroup = { label: string | null; items: NavItem[] };

const GROUPS: NavGroup[] = [
  { label: null, items: [{ href: "/admin", label: "Aujourd'hui", icon: "house" }] },
  {
    label: "Ventes",
    items: [
      { href: "/admin/requests", label: "Demandes", icon: "inbox", also: ["/admin/demandes"] },
      { href: "/admin/quotes", label: "Devis", icon: "file-text" },
      { href: "/admin/orders", label: "Commandes", icon: "package", also: ["/admin/commandes"] },
    ],
  },
  {
    label: "Atelier",
    items: [
      { href: "/admin/production", label: "Production", icon: "hammer" },
      { href: "/admin/deliveries", label: "Livraisons", icon: "truck" },
      { href: "/admin/calendar", label: "Agenda", icon: "calendar", also: ["/admin/visits"] },
    ],
  },
  {
    label: "Stock",
    items: [
      { href: "/admin/stock", label: "Matériaux", icon: "boxes" },
      { href: "/admin/stock/commandes", label: "Achats", icon: "clipboard-list" },
      { href: "/admin/stock/suppliers", label: "Fournisseurs", icon: "factory" },
    ],
  },
  { label: null, items: [{ href: "/admin/clients", label: "Clients", icon: "users", also: ["/admin/reviews"] }] },
  {
    label: "Catalogue",
    items: [
      { href: "/admin/produits", label: "Produits", icon: "tag" },
      { href: "/admin/boutique", label: "Boutique", icon: "store", manager: true },
    ],
  },
  {
    label: null,
    items: [
      { href: "/admin/dashboard", label: "Tableau de bord", icon: "chart", manager: true },
      { href: "/admin/settings", label: "Réglages", icon: "settings", manager: true },
    ],
  },
];

const allowed = (i: NavItem, role: Role) => !i.manager || role === "manager";

export function groupsFor(role: Role): NavGroup[] {
  return GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, role)) })).filter((g) => g.items.length > 0);
}

const MENU: NavItem = { href: "/admin/menu", label: "Plus", icon: "menu" };
const SEARCH: NavItem = { href: "/admin/search", label: "Rechercher", icon: "search" };

/** the five slots of the phone bar */
export function phoneBarFor(role: Role): NavItem[] {
  const find = (href: string) => GROUPS.flatMap((g) => g.items).find((i) => i.href === href)!;
  const base = [find("/admin"), find("/admin/requests"), find("/admin/orders")];
  return role === "manager" ? [...base, SEARCH, MENU] : [...base, find("/admin/deliveries"), MENU];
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
