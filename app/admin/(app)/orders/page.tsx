import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { adminLang } from "@/lib/admin/lang-server";
import { can } from "@/lib/admin/permissions/matrix";
import { todayLocal } from "@/lib/admin/time";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import { ATELIER_COLS, type AtelierRow, WEB_COLS, type WebRow, fromAtelier, fromWeb } from "@/lib/orders/list";
import { ORDER_STAGES, groupOrders, legacyOrdersQuery, orderTotals, ordersView, selectOrders, toItem } from "@/lib/orders/view";
import { supabaseServer } from "@/lib/supabase/server";
import { SplitView } from "@/components/admin/ui";
import { ORDER_NUMBER, RECORD, RECORD_TAB } from "@/lib/admin/split";
import { TableKeys } from "../TableKeys";
import { OrderRecordPage } from "./[number]/record";
import { OrdersBulk, type PlannableOrder } from "./OrdersBulk";
import { OrdersView } from "./OrdersView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Commandes") };
}

/**
 * Every order, atelier and site, as one view (CON-133, ADR 0007): filters, search, sort and the
 * grouping live in the address, so a link opens the same list. Each table is read whole up to CAP
 * (one Supabase read returns at most 1000 rows) and filtered in memory (`lib/orders/view.ts`);
 * the atelier makes a few hundred orders a year, so that is years of history.
 */
const CAP = 1000;

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  // links from before the views (`?stage=`, `?tab=`, `?source=`) still open the same list
  const legacy = legacyOrdersQuery(sp);
  if (legacy !== null) redirect(`/admin/orders${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(ordersView, params);
  const lang = await adminLang(params.get("lang"));

  const sb = await supabaseServer();
  // the saved views of this page, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "orders").order("position").order("created_at").limit(50);
  const [a, w] = await Promise.all([
    sb.from("order_list").select(ATELIER_COLS).order("created_at", { ascending: false }).limit(CAP),
    // a web order turned into atelier work is listed once, as that atelier order
    sb.from("shop_orders").select(WEB_COLS).is("orders", null).order("created_at", { ascending: false }).limit(CAP),
  ]);
  const atelier = (a.data ?? []) as AtelierRow[];
  const web = (w.data ?? []) as unknown as WebRow[];

  const today = todayLocal();
  const number = params.get(RECORD);
  const t = await adminT();
  const all = [...atelier.map(fromAtelier), ...web.map(fromWeb)].map((r) => toItem(r, today));
  const items = selectOrders(all, query);
  const sections = groupOrders(items, query.group);

  // every client once, under the name of their newest order, for the client filter's chip
  const clients = new Map<string, string>();
  for (const i of selectOrders(all, { ...query, q: "", f: {}, sort: ordersView.defaultSort })) if (!clients.has(i.clientKey)) clients.set(i.clientKey, i.client);

  // ready orders can be ticked and planned together (CON-124), by those who plan deliveries
  const ready: PlannableOrder[] = can(me.role, "deliveries.write")
    ? items.filter((i) => i.plannable).map((i) => ({ id: i.id, number: i.number, client: i.client }))
    : [];

  const view = (
    <OrdersView
      query={query}
      counts={countTabs(query, "stage", ORDER_STAGES, (q) => selectOrders(all, q).length)}
      saved={savedTabs(views.data ?? [], ordersView, "/admin/orders", params, (q) => selectOrders(all, q).length)}
      items={items}
      sections={sections}
      totals={orderTotals(items)}
      clients={[...clients].map(([value, label]) => ({ value, label }))}
      any={all.length > 0}
      capped={atelier.length >= CAP || web.length >= CAP}
      failed={!!(a.error ?? w.error)}
      lang={lang}
    />
  );
  return (
    <>
      <TableKeys />
      <SplitView
        kind="order" lang={lang}
        record={number && ORDER_NUMBER.test(number) ? <OrderRecordPage key={number} number={number} missing={<p className="alert alert-bad" role="alert" data-split-missing>{t("Fiche {n} introuvable.", { n: number })}</p>} asked={params.get(RECORD_TAB) ?? undefined} /> : null}
        list={ready.length > 0 ? <OrdersBulk orders={ready} today={today} lang={lang}>{view}</OrdersBulk> : view}
      />
    </>
  );
}
