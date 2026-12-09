import type { NextStep } from "@/lib/orders/next";

/** the order page's tabs, in the order the work happens */
export const ORDER_TABS = [
  { key: "paiements", label: "Paiements" },
  { key: "fabrication", label: "Fabrication" },
  { key: "livraison", label: "Livraison" },
  { key: "documents", label: "Documents" },
  { key: "historique", label: "Historique" },
] as const;
export type OrderTab = (typeof ORDER_TABS)[number]["key"];

/** section anchors that older links use, and the tab that holds them */
export const HASH_TAB: Record<string, OrderTab> = {
  livraison: "livraison", couriers: "livraison", materiaux: "fabrication",
};

const isTab = (x: unknown): x is OrderTab => ORDER_TABS.some((t) => t.key === x);

/** the tab asked for, else the one where the next step happens */
export function pickTab(asked: unknown, next: NextStep | null): OrderTab {
  if (isTab(asked)) return asked;
  if (next?.kind === "status") return "fabrication";
  if (next?.kind === "delivery") return "livraison";
  return "paiements";
}
