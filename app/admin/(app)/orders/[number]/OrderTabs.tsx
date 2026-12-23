"use client";
import { useT } from "@/app/admin/Providers";
import { Tab, TabList } from "@astryxdesign/core/TabList";
import { useRouter, useSearchParams } from "next/navigation";
import { usePane } from "@/components/admin/ui";
import { tabSearch } from "@/lib/admin/split";
import { useEffect, useEffectEvent, useRef } from "react";
import { HASH_TAB, ORDER_TABS, type OrderTab } from "./tabs";

/** a tab's address: beside the list it keeps the list's own query (CON-185) */
export function useTabHref() {
  const search = useSearchParams().toString();
  const pane = usePane() !== null;
  return (tab: string) => tabSearch(search, tab, pane);
}

/**
 * The order's sections as tabs (CON-42), one per kind of work, instead of eleven cards in a row.
 * Each tab is a link (`?tab=`), so the server renders only what is open and a tab can be shared.
 * Old links that point at a section (`#livraison`, `#materiaux`) still land on the right tab.
 */
export function OrderTabs({ active, explicit }: { active: OrderTab; explicit: boolean }) {
  const t = useT();
  const router = useRouter();
  const href = useTabHref();
  const pinned = useEffectEvent((tab: string, hash: string) => router.replace(`${href(tab)}${hash}`, { scroll: false }));
  useEffect(() => {
    if (explicit) return;
    const hash = window.location.hash.slice(1);
    const tab = HASH_TAB[hash];
    // An old link to a section opens its tab. Any other address without a tab pins the tab the
    // page opened on: otherwise the open tab follows the next step, and recording the deposit
    // would swap Paiements for Fabrication under the person's hand. A real router navigation,
    // so the server renders later updates for this tab.
    pinned(tab ?? active, hash ? `#${hash}` : "");
  }, [active, explicit]);
  // on a phone the tab bar scrolls sideways: keep the open tab in sight (Historique sits past the edge)
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bar.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);
  return (
    // narrow: the bar scrolls sideways and fades at its edge. No arrow over it (spec D13): it covered the last tab
    <div data-order-tabs ref={bar} className="max-md:[&_.astryx-tab-scroll-button]:hidden">
      <TabList value={active} onChange={() => {}} hasDivider overflow="auto" aria-label={t("Sections de la commande")}>
        {ORDER_TABS.map((tab) => <Tab key={tab.key} value={tab.key} label={t(tab.label)} href={href(tab.key)} />)}
      </TabList>
    </div>
  );
}
