import { adminT } from "@/lib/admin/lang-server";
import { redirect } from "next/navigation";
import { todayLocal } from "@/lib/admin/time";
import { parseView } from "@/lib/admin/views/query";
import { requireCan } from "@/lib/auth/session";
import {
  type TripRow, deliveriesView, deliveryTotals, fromReady, fromTrip, groupDeliveryItems, legacyDeliveriesQuery, optionsOf, selectDeliveries,
} from "@/lib/deliveries/view";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { DeliveriesView } from "./DeliveriesView";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Livraisons") };
}

/** one Supabase read returns at most 1000 rows; past that the page says the list is cut */
const CAP = 1000;
const COLS = "id, order_id, number, client_name, client_phone, mode, status, planned_on, slot, city, client_city, driver_id, install, courier, tracking, tracking_url, cod_c, items_n, delivered_at, created_at";

/**
 * The deliveries as one view (CON-173, ADR 0007): what is still to make, the ready orders nobody
 * planned yet, and what arrived in the last seven days. Filters, search, sort and the grouping
 * live in the address; the rows are read whole and worked out in `lib/deliveries/view.ts`.
 */
export default async function Deliveries({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  await requireCan("deliveries.read");
  const sp = await searchParams;
  // links from before the views (`?qui=`) still open the same list
  const legacy = legacyDeliveriesQuery(sp);
  if (legacy !== null) redirect(`/admin/deliveries${legacy ? `?${legacy}` : ""}`);

  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const query = parseView(deliveriesView, params);
  const t = await adminT();
  const sb = await supabaseServer();
  const today = todayLocal();
  // delivered in the last seven days, counted from the start of that day
  const since = new Date(`${today}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 7);
  const [open, done, ready, team] = await Promise.all([
    sb.from("delivery_list").select(COLS).in("status", ["planned", "out"]).order("planned_on", { ascending: true, nullsFirst: false }).order("created_at").limit(CAP),
    sb.from("delivery_list").select(COLS).eq("status", "delivered").gte("delivered_at", since.toISOString()).order("delivered_at", { ascending: false }).limit(CAP),
    sb.from("orders").select("id, number, due_on, created_at, clients!inner(name, phone, city)").eq("status", "ready").order("due_on", { ascending: true, nullsFirst: false }).limit(CAP),
    sb.from("profiles").select("id, full_name"),
  ]);

  const names = new Map((team.data ?? []).map((p) => [p.id, p.full_name]));
  const driver = (id: string) => names.get(id) ?? t("Ancien membre");
  const planned = new Set((open.data ?? []).map((d) => d.order_id));
  const all = [
    ...[...(open.data ?? []), ...(done.data ?? [])].flatMap((d) => fromTrip(d as TripRow, today, driver) ?? []),
    ...(ready.data ?? []).filter((o) => !planned.has(o.id)).map((o) =>
      fromReady({ id: o.id, number: o.number, due_on: o.due_on, created_at: o.created_at, client_name: o.clients.name, client_phone: o.clients.phone, client_city: o.clients.city })),
  ];
  const items = selectDeliveries(all, query);
  const narrowed = query.q !== "" || Object.keys(query.f).length > 0;

  return (
    <>
      <TableKeys />
      <DeliveriesView
        query={query}
        items={items}
        // the whole list says "nothing today"; a filtered one only shows what matches
        sections={groupDeliveryItems(items, query.group, !narrowed)}
        totals={deliveryTotals(items)}
        zones={optionsOf(all, "zone")}
        couriers={optionsOf(all, "courier")}
        clients={optionsOf(all, "client")}
        today={today}
        any={all.length > 0}
        cap={[open, done, ready].some((r) => (r.data ?? []).length >= CAP) ? CAP : null}
        failed={!!(open.error ?? done.error ?? ready.error)}
      />
    </>
  );
}
