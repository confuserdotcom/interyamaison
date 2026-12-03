"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { SETTINGS_TABS } from "./tabs";

const ITEMS = SETTINGS_TABS;

/** "Réglages · Équipe": the page title names where you are (docs/ADMIN-DESIGN.md §6) */
export function SettingsTitle() {
  const path = usePathname();
  const here = ITEMS.find((i) => i.href === path);
  return <h1>{here ? `Réglages · ${here.label}` : "Réglages"}</h1>;
}

export function SubNav({ show }: { show: string[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Réglages">
      <ul className="subnav">
        {ITEMS.filter((i) => show.includes(i.href)).map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={path === i.href ? "page" : undefined}>{i.label}</Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
