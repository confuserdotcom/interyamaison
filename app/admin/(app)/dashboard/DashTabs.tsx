"use client";
import { useT } from "@/app/admin/Providers";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { TABS, TAB_LABEL, type Tab as DashTab } from "@/lib/dashboard/tabs";

/** the dashboard's four tabs (CON-187): links, so a tab keeps the period and can be shared */
export function DashTabs({ active, period }: { active: DashTab; period: string }) {
  const t = useT();
  return (
    <div data-dash-tabs className="min-w-0">
      <TabList value={active} onChange={() => {}} overflow="auto" aria-label={t("Sections du tableau de bord")}>
        {TABS.map((x) => <Tab key={x} value={x} label={t(TAB_LABEL[x])} href={`/admin/dashboard?${period}&tab=${x}`} />)}
      </TabList>
    </div>
  );
}
