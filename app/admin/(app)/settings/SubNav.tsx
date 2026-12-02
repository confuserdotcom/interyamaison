"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/admin/settings", label: "L'atelier" },
  { href: "/admin/settings/users", label: "Équipe" },
  { href: "/admin/settings/billing", label: "Facturation" },
  { href: "/admin/settings/automations", label: "Automatisations" },
  { href: "/admin/settings/services", label: "Services externes" },
  { href: "/admin/settings/ai", label: "IA" },
  { href: "/admin/settings/demo", label: "Démo" },
];

export function SubNav() {
  const path = usePathname();
  return (
    <nav aria-label="Réglages">
      <ul className="subnav">
        {ITEMS.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={path === i.href ? "page" : undefined}>{i.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
