"use client";
import { House, LogOut, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Role } from "@/lib/auth/access";
import { signOut } from "./signout/actions";

export type NavItem = { href: string; label: string; icon: LucideIcon; manager?: boolean };

/** phase 1 has two places; later phases add theirs here (five at most on the phone bar) */
export const NAV: NavItem[] = [
  { href: "/admin", label: "Aujourd'hui", icon: House },
  { href: "/admin/settings", label: "Réglages", icon: Settings, manager: true },
];

const ROLE: Record<Role, string> = { manager: "Gérant", staff: "Atelier" };

export function Nav({ name, role }: { name: string; role: Role }) {
  const path = usePathname();
  const items = NAV.filter((i) => !i.manager || role === "manager");
  return (
    <nav className="nav" aria-label="Admin">
      <p className="nav-brand wordmark">Interya</p>
      <ul>
        {items.map(({ href, label, icon: Icon }) => {
          const here = href === "/admin" ? path === "/admin" : path === href || path.startsWith(href + "/");
          return (
            <li key={href}>
              <Link href={href} aria-current={here ? "page" : undefined}>
                <Icon aria-hidden="true" strokeWidth={1.75} />
                <span>{label}</span>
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
        <button className="btn btn-quiet btn-small">
          <LogOut aria-hidden="true" strokeWidth={1.75} />
          Se déconnecter
        </button>
      </form>
    </nav>
  );
}
