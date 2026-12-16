import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { localToUtc, todayLocal } from "@/lib/admin/time";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { READ_MAX, readAll } from "@/lib/admin/paging/readAll";
import { can } from "@/lib/admin/permissions/matrix";
import { requireCan } from "@/lib/auth/session";
import { DELIVERY_STATES,
  type TripRow, deliveriesView, deliveryTotals, fromReady, fromTrip, groupDeliveryItems, legacyDeliveriesQuery, optionsOf, selectDeliveries,
} from "@/lib/deliveries/view";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { DeliveriesView } from "./DeliveriesView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Livraisons") };
}

const COLS = "id, order_id, number, client_name, client_phone, mode, status, planned_on, slot, city, client_city, driver_id, install, courier, tracking, tracking_url, cod_c, items_n, delivered_at, created_at";

/**
 * The deliveries as one view (CON-173, ADR 0007): what is still to make, the ready orders nobody
 * planned yet, and what arrived in the last seven days. Filters, search, sort and the grouping
 * live in the address; the rows are read whole and worked out in `lib/deliveries/view.ts`.
 */
export default async function Deliveries({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("deliveries.read");
  // an artisan sees the deliveries but neither moves one nor opens an order (CON-227)
  const write = can(me.role, "deliveries.write");
  const orders = can(me.role, "sales.read");
  const sp = await searchParams;
  // links from before the views (`?qui=`) still open the same list
  const legacy = legacyDeliveriesQuery(sp);
  if (legacy !== null) redirect(`/admin/deliveries${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(deliveriesView, params);
  const t = await adminT();
  const sb = await supabaseServer();
  // this page's saved views, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "deliveries").order("position").order("created_at").limit(50);
  const today = todayLocal();
  // delivered in the last seven days, counted from midnight in Oujda that day, not midnight UTC
  const weekAgo = new Date(`${today}T12:00:00Z`);
  weekAgo.setUTCDate(weekAgo.getUTCDate() - 7);
  const day = weekAgo.toISOString().slice(0, 10);
  const since = localToUtc(`${day}T00:00`) ?? new Date(`${day}T00:00:00Z`);
  // every row, not only the first 1000 one read returns: the counts and totals are over the whole list
  const [open, done, ready, team] = await Promise.all([
    readAll((a, b) => sb.from("delivery_list").select(COLS).in("status", ["planned", "out"]).order("planned_on", { ascending: true, nullsFirst: false }).order("created_at").order("id").range(a, b), (d) => d.id!),
    readAll((a, b) => sb.from("delivery_list").select(COLS).eq("status", "delivered").gte("delivered_at", since.toISOString()).order("delivered_at", { ascending: false }).order("id").range(a, b), (d) => d.id!),
    readAll((a, b) => sb.from("orders").select("id, number, due_on, created_at, clients!inner(name, phone, city)").eq("status", "ready").order("due_on", { ascending: true, nullsFirst: false }).order("id").range(a, b), (o) => o.id),
    sb.from("profiles").select("id, full_name"),
  ]);

  const names = new Map((team.data ?? []).map((p) => [p.id, p.full_name]));
  const driver = (id: string) => names.get(id) ?? t("Ancien membre");
  const planned = new Set(open.rows.map((d) => d.order_id));
  const all = [
    ...[...open.rows, ...done.rows].flatMap((d) => fromTrip(d as TripRow, today, driver) ?? []),
    ...ready.rows.filter((o) => !planned.has(o.id)).map((o) =>
      fromReady({ id: o.id, number: o.number, due_on: o.due_on, created_at: o.created_at, client_name: o.clients.name, client_phone: o.clients.phone, client_city: o.clients.city })),
  ];
  const items = selectDeliveries(all, query);
  const narrowed = query.q !== "" || Object.keys(query.f).length > 0;

  return (
    <>
      <TableKeys />
      <DeliveriesView
        write={write}
        open={orders}
        query={query}
        counts={countTabs(query, "state", DELIVERY_STATES, (q) => selectDeliveries(all, q).length)}
        saved={savedTabs(views.data ?? [], deliveriesView, "/admin/deliveries", params, (q) => selectDeliveries(all, q).length)}
        items={items}
        // the whole list says "nothing today"; a filtered one only shows what matches
        sections={groupDeliveryItems(items, query.group, !narrowed)}
        totals={deliveryTotals(items)}
        zones={optionsOf(all, "zone")}
        couriers={optionsOf(all, "courier")}
        clients={optionsOf(all, "client")}
        today={today}
        any={all.length > 0}
        cap={[open, done, ready].some((r) => r.capped) ? READ_MAX : null}
        failed={[open, done, ready].some((r) => r.failed)}
      />
    </>
  );
}
