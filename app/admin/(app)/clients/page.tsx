import { adminT } from "@/lib/admin/lang-server";
import { cookies } from "next/headers";
import { adminLang } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { can } from "@/lib/admin/permissions/matrix";
import { UI_COOKIE, parseUi } from "@/lib/admin/ui-cookie";
import { STAGES } from "@/lib/clients/stage";
import { countTabs, savedTabs } from "@/lib/admin/views/tabs";
import { parseView } from "@/lib/admin/views/query";
import { buildClientRows, selectClients, type ClientFacts, type ClientRecord } from "@/lib/clients/board";
import { viewLinks } from "@/lib/server/privileged/workFiles";
import { supabaseServer } from "@/lib/supabase/server";
import { TableKeys } from "../TableKeys";
import { ClientsView, type ClientItem } from "./ClientsView";
import { clientsView } from "./spec";

export async function generateMetadata() {
  const t = await adminT();
  return { title: t("Clients") };
}

/**
 * Every client with where they stand (ADR 0007 views): a list, a board by stage and photo cards.
 * The stage, the amount spent and the last piece are worked out here from the requests, quotes and
 * orders (`lib/clients/board.ts`), never stored, so they cannot drift from what happened.
 *
 * The atelier has a few hundred clients, so the page reads them all and filters in memory; past
 * CAP the newest are shown and the page says so (one Supabase read returns at most 1000 rows).
 */
const CAP = 1000;

type Order = { id: string; client_id: string; status: string; agreed_c: number; created_at: string; order_items: { label: string }[]; deliveries: { delivered_at: string | null }[] };
type ShopLine = { title?: string; image?: string };

export default async function Clients({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const me = await requireCan("sales.read");
  const sp = await searchParams;
  const params = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => [k, x]) : [[k, v]])));
  const remembered = parseUi((await cookies()).get(UI_COOKIE)?.value).views.clients;
  const query = parseView(clientsView, params, remembered);
  const lang = await adminLang(params.get("lang"));

  const sb = await supabaseServer();
  // the saved views of this page, as tabs; RLS leaves out what this person may not see (CON-90)
  const views = await sb.from("admin_views").select("id, name, query").eq("page", "clients").order("position").order("created_at").limit(50);
  const [clients, requests, quotes, orders, shop] = await Promise.all([
    sb.from("clients").select("id, name, phone, email, city, kind, blocked, created_at").order("created_at", { ascending: false }).limit(CAP),
    sb.from("requests").select("client_id, status, source, topic, created_at").not("client_id", "is", null).order("created_at", { ascending: false }).limit(CAP),
    sb.from("quotes").select("client_id, status, sent_at, created_at").order("created_at", { ascending: false }).limit(CAP),
    sb.from("orders").select("id, client_id, status, agreed_c, created_at, order_items(label), deliveries(delivered_at)").order("created_at", { ascending: false }).limit(CAP),
    sb.from("shop_orders").select("phone, status, total_c, created_at, lines").order("created_at", { ascending: false }).limit(CAP),
  ]);
  const failed = [clients, requests, quotes, orders, shop].some((r) => r.error);

  const records: ClientRecord[] = (clients.data ?? []).map((c) => ({
    id: c.id, name: c.name, phone: c.phone, email: c.email, city: c.city, kind: c.kind, blocked: c.blocked, createdAt: c.created_at,
  }));
  const facts: ClientFacts = {
    requests: (requests.data ?? []).map((r) => ({ clientId: r.client_id!, status: r.status, source: r.source, topic: r.topic, at: r.created_at })),
    quotes: (quotes.data ?? []).map((q) => ({ clientId: q.client_id, status: q.status, at: q.sent_at ?? q.created_at })),
    orders: ((orders.data ?? []) as unknown as Order[]).map((o) => ({
      id: o.id,
      clientId: o.client_id,
      status: o.status as ClientFacts["orders"][number]["status"],
      agreedC: o.agreed_c,
      at: o.created_at,
      deliveredAt: o.deliveries.map((d) => d.delivered_at).filter((d): d is string => !!d).sort().at(-1) ?? null,
      piece: o.order_items[0]?.label ?? null,
    })),
    shopOrders: (shop.data ?? []).map((s) => {
      const first = (Array.isArray(s.lines) ? (s.lines as ShopLine[]) : [])[0];
      return { phone: s.phone, status: s.status, totalC: s.total_c, at: s.created_at, piece: first?.title ?? null, image: first?.image ?? null };
    }),
  };

  const now = new Date();
  const all = buildClientRows(records, facts, now);
  const rows = selectClients(all, query);

  // Cities as typed, one entry per key, the most common spelling as its label.
  const spellings = new Map<string, Map<string, number>>();
  for (const r of all) {
    const m = spellings.get(r.cityKey) ?? new Map<string, number>();
    const label = r.city?.trim() || (lang === "fr" ? "Sans ville" : "No city");
    m.set(label, (m.get(label) ?? 0) + 1);
    spellings.set(r.cityKey, m);
  }
  const cities = [...spellings]
    .map(([value, m]) => ({ value, label: [...m].sort((a, b) => b[1] - a[1])[0][0], n: [...m.values()].reduce((a, b) => a + b, 0) }))
    .sort((a, b) => (a.value === "none" ? 1 : b.value === "none" ? -1 : b.n - a.n || a.label.localeCompare(b.label, "fr")))
    .map(({ value, label }) => ({ value, label }));

  // Workshop photos are private: sign them only when the cards are on screen.
  const photos = new Map<string, string>();
  if (query.view === "cards") {
    const ids = rows.map((r) => r.orderId).filter((id): id is string => !!id);
    if (ids.length) {
      const { data } = await sb.from("order_photos").select("order_id, path").in("order_id", ids).eq("shown", true).order("created_at", { ascending: false });
      const path = new Map<string, string>();
      for (const p of data ?? []) if (!path.has(p.order_id)) path.set(p.order_id, p.path);
      const links = await viewLinks([...path.values()]);
      for (const [orderId, p] of path) {
        const url = links.get(p);
        if (url) photos.set(orderId, url);
      }
    }
  }

  const items: ClientItem[] = rows.map((r) => ({
    id: r.id, name: r.name, phone: r.phone, email: r.email, city: r.city, cityKey: r.cityKey, kind: r.kind, blocked: r.blocked,
    stage: r.stage, lastAt: r.lastAt, spent: r.spent, channels: r.channels, piece: r.piece,
    photo: (r.orderId && photos.get(r.orderId)) || r.image,
  }));

  return (
    <>
      <TableKeys />
      <ClientsView query={query} counts={countTabs(query, "stage", STAGES, (q) => selectClients(all, q).length)} saved={savedTabs(views.data ?? [], clientsView, "/admin/clients", params, (q) => selectClients(all, q).length)} items={items} total={all.length} capped={records.length >= CAP} failed={failed} cities={cities} now={now.toISOString()} lang={lang} canWrite={can(me.role, "sales.write")} />
    </>
  );
}
