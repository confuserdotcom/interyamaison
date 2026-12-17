// The dashboard on one screen (CON-187, spec D6): six figures on top, four tabs under them.
// Pure, so the page, the export and the tests share one list of what belongs where.

import { type T, fr, frT } from "@/lib/admin/i18n/core";
import { formatMAD } from "@/lib/money";
import { change } from "./period";
import { type Dashboard, type Part, hours, margin } from "./report";

export const TABS = ["sales", "sells", "speed", "stock"] as const;
export type Tab = (typeof TABS)[number];
export const TAB_LABEL: Record<Tab, string> = { sales: fr("Ventes"), sells: fr("Ce qui se vend"), speed: fr("Délais"), stock: fr("Stock") };
/** the tables a tab's CSV holds: every part is in exactly one tab */
export const TAB_PARTS: Record<Tab, readonly Part[]> = {
  sales: ["site", "money", "series", "funnel", "sources"],
  sells: ["sells"],
  speed: ["speed", "staff"],
  stock: ["stock"],
};
/** the tab's name in the CSV's file name */
export const TAB_FILE: Record<Tab, string> = { sales: "ventes", sells: "ce-qui-se-vend", speed: "delais", stock: "stock" };
export const isTab = (s: unknown): s is Tab => typeof s === "string" && (TABS as readonly string[]).includes(s);
/** an address without a tab, or with an unknown one, opens the first */
export const readTab = (s: unknown): Tab => (isTab(s) ? s : "sales");

export type Figure = {
  id: "received" | "to-collect" | "confirmed" | "reply" | "late" | "margin";
  label: string;
  value: string;
  /** percent since the period before; null when there is nothing to compare with */
  change: number | null;
  note?: string;
  /** the list behind the figure, and its name for a screen reader */
  href: string;
  opens: string;
};

/**
 * The six figures. `prev` is the same report for the period before. Money left to collect and late
 * orders show today's value; their change compares each period's figure as it stood at the end of
 * that period (CON-240). A database without those figures yet gives no change rather than a guess.
 * The first reply is the median when the database gives it, which one very late reply does not move.
 */
/** the median first reply where the database gives it, else the average */
const reply = (d: Dashboard) => (d.speed.reply_med_h !== undefined ? d.speed.reply_med_h : d.speed.reply_h);

export function figures(d: Dashboard, prev: Dashboard | null, t: T = frT): Figure[] {
  const mg = margin(d.stock), was = prev && margin(prev.stock);
  const fresh = d.speed.late.filter((l) => l.due_on >= d.from && l.due_on <= d.to).length;
  const vs = (now: number | null, before: number | null | undefined) => (now == null || before == null ? null : change(now, before));
  return [
    {
      id: "received", label: t("Encaissé"), value: formatMAD(d.money.received_c), change: vs(d.money.received_c, prev?.money.received_c),
      href: "/admin/orders?f=pay:paid", opens: t("voir les commandes payées"),
    },
    {
      id: "to-collect", label: t("Reste à encaisser"), value: formatMAD(d.money.to_collect_c), change: vs(d.money.to_collect_end_c ?? null, prev?.money.to_collect_end_c), note: t("aujourd'hui"),
      href: "/admin/orders?f=pay:due", opens: t("voir les commandes à encaisser"),
    },
    {
      id: "confirmed", label: t("Commandes confirmées"), value: formatMAD(d.money.confirmed_c), change: vs(d.money.confirmed_c, prev?.money.confirmed_c),
      note: t.n(d.money.orders, "{n} commande", "{n} commandes"),
      href: "/admin/orders?f=stage:delivered,stage:open", opens: t("voir les commandes"),
    },
    {
      id: "reply", label: t("Première réponse"), value: hours(reply(d), t), change: vs(reply(d), prev && reply(prev)),
      note: !d.speed.replied ? t("aucune réponse") : d.speed.reply_med_h !== undefined ? t("médiane") : t("en moyenne"),
      href: "/admin/requests", opens: t("voir les demandes"),
    },
    {
      id: "late", label: t("En retard"), value: String(d.speed.late.length), change: vs(d.speed.late_end ?? null, prev?.speed.late_end),
      note: fresh ? t("dont {n} sur la période", { n: fresh }) : t("aujourd'hui"),
      href: "/admin/orders?f=promised:overdue", opens: t("voir les commandes en retard"),
    },
    {
      id: "margin", label: t("Marge matière"), 
      // whole dirhams here, so it fits its tile; the Stock tab has the centimes
      value: mg ? formatMAD(Math.round(mg.c / 100) * 100) : "–", change: vs(mg?.c ?? null, was?.c),
      note: mg ? (mg.pct != null ? t("{pct} % des ventes", { pct: mg.pct }) : undefined) : t("aucune commande avec ses matières"),
      href: "/admin/stock", opens: t("voir le stock"),
    },
  ];
}
