"use client";
import { useT } from "@/app/admin/Providers";
import { usePathname } from "next/navigation";
import { SubNav as KitSubNav, PageHeader } from "@/components/admin/ui";
import { SETTINGS_TABS } from "./tabs";

const ITEMS = SETTINGS_TABS;

/** "Réglages · Équipe": the page title names where you are (docs/ADMIN-DESIGN.md §6) */
export function SettingsTitle() {
  const t = useT();
  const path = usePathname();
  const here = ITEMS.find((i) => i.href === path);
  return <PageHeader title={here ? t("Réglages · {label}", { label: t(here.label) }) : t("Réglages")} />;
}

export function SubNav({ show }: { show: string[] }) {
  const t = useT();
  const path = usePathname();
  return <KitSubNav label={t("Réglages")} items={ITEMS.filter((i) => show.includes(i.href)).map((i) => ({ ...i, label: t(i.label) }))} here={path} />;
}
