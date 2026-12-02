"use client";
import { Bell, House, Inbox, LogOut, Package, Settings, ShoppingBag, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/auth/access";
import { signOut } from "./signout/actions";

export type NavItem = { href: string; label: string; icon: LucideIcon; manager?: boolean; also?: string[] };

/** every place in the admin; six at most, so the phone bar stays readable (keep labels short) */
export const NAV: NavItem[] = [
  { href: "/admin", label: "Aujourd'hui", icon: House, also: ["/admin/calendar", "/admin/dashboard"] },
  { href: "/admin/requests", label: "Demandes", icon: Inbox },
  // quotes live under the same entry: they lead to orders
  { href: "/admin/orders", label: "Commandes", icon: Package, also: ["/admin/quotes", "/admin/production", "/admin/deliveries", "/admin/stock", "/admin/sav"] },
  // the website: shop orders, leads, catalogue, settings and journal articles (see ShopNav)
  { href: "/admin/commandes", label: "Boutique", icon: ShoppingBag, also: ["/admin/demandes", "/admin/produits", "/admin/boutique", "/admin/journal"] },
  { href: "/admin/clients", label: "Clients", icon: Users, also: ["/admin/reviews"] },
  { href: "/admin/settings", label: "Réglages", icon: Settings, manager: true },
];

const ROLE: Record<Role, string> = { manager: "Gérant", staff: "Atelier" };

export function Nav({ name, role, unanswered = 0 }: { name: string; role: Role; unanswered?: number }) {
  const path = usePathname();
  const items = NAV.filter((i) => !i.manager || role === "manager");
  return (
    <nav className="nav" aria-label="Admin">
      <p className="nav-brand wordmark">Interya</p>
      <ul>
        {items.map(({ href, label, icon: Icon, also = [] }) => {
          const here = href === "/admin" ? path === "/admin" || also.some((h) => path.startsWith(h)) : [href, ...also].some((h) => path === h || path.startsWith(h + "/"));
          return (
            <li key={href}>
              <Link href={href} aria-current={here ? "page" : undefined}>
                <span className="nav-icon">
                  <Icon aria-hidden="true" strokeWidth={1.75} />
                  {href === "/admin/requests" && unanswered > 0 && <span className="badge" data-unanswered={unanswered}>{unanswered > 99 ? "99+" : unanswered}</span>}
                </span>
                <span>{label}{href === "/admin/requests" && unanswered > 0 && <span className="sr-only">, {unanswered} sans réponse</span>}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={signOut} className="nav-me">
        <span className="who">
          <strong>{name}</strong>
          <span className="meta">{ROLE[role]}</span>
        </span>
        <Link className="btn btn-quiet btn-small" href="/admin/notifications" aria-current={path === "/admin/notifications" ? "page" : undefined} data-notif-link-desk>
          <Bell aria-hidden="true" strokeWidth={1.75} />
          Notifications
        </Link>
        <button className="btn btn-quiet btn-small">
          <LogOut aria-hidden="true" strokeWidth={1.75} />
          Se déconnecter
        </button>
      </form>
    </nav>
  );
}
