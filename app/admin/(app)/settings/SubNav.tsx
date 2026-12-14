"use client";
import { usePathname } from "next/navigation";
import { SubNav as KitSubNav, PageHeader } from "@/components/admin/ui";
import { SETTINGS_TABS } from "./tabs";

const ITEMS = SETTINGS_TABS;

/** "Réglages · Équipe": the page title names where you are (docs/ADMIN-DESIGN.md §6) */
export function SettingsTitle() {
  const path = usePathname();
  const here = ITEMS.find((i) => i.href === path);
  return <PageHeader title={here ? `Réglages · ${here.label}` : "Réglages"} />;
}

export function SubNav({ show }: { show: string[] }) {
  const path = usePathname();
  return <KitSubNav label="Réglages" items={ITEMS.filter((i) => show.includes(i.href))} here={path} />;
}
