import "server-only";
import type { Cap } from "@/lib/admin/permissions/matrix";
import type { Ctx } from "@/lib/admin/commands/types";
import { ORDER_STATUS as SHOP_STATUS, PAYMENT_STATUS } from "@/lib/admin/orders";
import { dayKey } from "@/lib/admin/time";
import { CASE_KIND, CASE_STATUS } from "@/lib/aftersales/labels";
import { MODE_LABEL, SLOT_LABEL } from "@/lib/deliveries/plan";
import { formatMAD } from "@/lib/money";
import { STEP_LABEL, progress } from "@/lib/production/steps";
import { ORDER_STATUS, QUOTE_STATUS } from "@/lib/quotes/labels";
import { SOURCE, STATUS as REQUEST_STATUS } from "@/lib/requests/labels";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import { priceFor } from "@/lib/shop/pricing";
import { type Unit, UNIT_LABEL } from "@/lib/stock/bom";
import { PURCHASE_STATUS } from "@/lib/stock/purchase";
import { KIND_LABEL as VISIT_KIND } from "@/lib/visits/plan";
import { cell, fromClient } from "./text";

/**
 * What the assistant can read, one entry per kind of record: who may, where it is, and which few
 * fields reach the model (CON-334). Everything is read with the person's own client, so row-level
 * security decides what exists for them; `cap` only gives a clear refusal instead of an empty list.
 *
 * Phone numbers, e-mail addresses and street addresses are left out on purpose: the model does not
 * need them to find or count things, and the record's own screen shows them.
 */

// a row of any table or view; each kind below reads only the columns it selects
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;
type Lines = [label: string, value: string][];

export type RecordKind = {
  title: string;
  cap: Cap;
  from: string;
  /** the table whose history (`activity`) tells what changed on this record */
  table: string;
  cols: string;
  /** the column `ref` looks up: the number the team knows, or the id */
  key: string;
  order: [column: string, ascending: boolean];
  status?: { column: string; labels: Record<string, string> };
  /** the days a list can be limited to; `ts` columns hold an instant, the others a calendar day */
  created?: string;
  due?: string;
  /** late means: due before today and still in one of these states */
  late?: string[];
  search: string[];
  heads: string[];
  cells: (r: Row) => string[];
  href: (r: Row) => string;
  more?: (ctx: Ctx, r: Row) => Promise<Lines>;
};

const mad = (c: number | null | undefined) => (c === null || c === undefined ? "" : formatMAD(c));
/** a stored instant or day as `2026-12-18`, the one format the model reads and writes */
const day = (v: string | null | undefined) => (!v ? "" : v.length > 10 ? dayKey(v) : v);
const word = (labels: Record<string, string>, v: string | null | undefined) => (v ? labels[v] ?? v : "");
const shopLabels = Object.fromEntries(Object.entries(SHOP_STATUS).map(([k, v]) => [k, v.label]));
const DELIVERY_STATUS = { planned: "Prévue", out: "En route", delivered: "Livrée", cancelled: "Annulée" };
const VISIT_STATUS = { planned: "Prévu", done: "Fait", missed: "Manqué", cancelled: "Annulé" };
const REVIEW_STATUS = { new: "À lire", approved: "Publié", hidden: "Masqué" };
const lineText = (l: Row) => `${l.qty} × ${cell(l.label)} (${mad(l.unit_c)})`;

export const RECORDS = {
  request: {
    title: "Demandes", cap: "sales.read", from: "request_list", table: "requests", key: "number", order: ["created_at", false],
    cols: "id, number, client_name, source, status, topic, city, created_at, first_reply_at",
    status: { column: "status", labels: REQUEST_STATUS }, created: "created_at", search: ["number", "client_name", "topic", "city"],
    heads: ["ref", "client", "source", "status", "subject", "city", "received", "first reply"],
    cells: (r) => [r.number, cell(r.client_name), word(SOURCE, r.source), word(REQUEST_STATUS, r.status), cell(r.topic, 40), cell(r.city, 30), day(r.created_at), day(r.first_reply_at) || "none"],
    href: (r) => `/admin/requests/${r.number}`,
    async more(ctx, r) {
      const [{ data: q }, { data: events }] = await Promise.all([
        ctx.sb.from("requests").select("message").eq("id", r.id).maybeSingle(),
        ctx.sb.from("request_events").select("at, kind, body, remind_at").eq("request_id", r.id).order("at", { ascending: false }).limit(8),
      ]);
      return [
        ...(q?.message ? [["message", fromClient(q.message)] as [string, string]] : []),
        // the body of an e-mail or a message quotes the client, so all of it counts as their words
        ...(events ?? []).map((e): [string, string] => [`${day(e.at)} ${e.kind}`, [e.body ? fromClient(e.body, 160) : "", e.remind_at ? `reminder ${day(e.remind_at)}` : ""].filter(Boolean).join(" ")]),
      ];
    },
  },
  quote: {
    title: "Devis", cap: "sales.read", from: "quotes", table: "quotes", key: "number", order: ["created_at", false],
    cols: "id, number, status, total_c, created_at, sent_at, valid_until, decline_reason, clients(name)",
    status: { column: "status", labels: QUOTE_STATUS }, created: "created_at", due: "valid_until", late: ["sent"], search: ["number"],
    heads: ["ref", "client", "status", "total", "sent", "valid until"],
    cells: (r) => [r.number, cell(r.clients?.name), word(QUOTE_STATUS, r.status), mad(r.total_c), day(r.sent_at) || "no", day(r.valid_until)],
    href: (r) => `/admin/quotes/${r.number}`,
    async more(ctx, r) {
      const { data } = await ctx.sb.from("quote_lines").select("label, qty, unit_c").eq("quote_id", r.id).order("position").limit(15);
      return [...(data ?? []).map((l): [string, string] => ["line", lineText(l)]), ...(r.decline_reason ? [["declined because", fromClient(r.decline_reason, 200)] as [string, string]] : [])];
    },
  },
  order: {
    title: "Commandes", cap: "sales.read", from: "order_list", table: "orders", key: "number", order: ["created_at", false],
    cols: "id, number, client_name, status, agreed_c, left_c, due_on, created_at",
    status: { column: "status", labels: ORDER_STATUS }, created: "created_at", due: "due_on",
    late: ["confirmed", "in_production", "ready", "out_for_delivery", "on_hold"], search: ["number", "client_name"],
    heads: ["ref", "client", "status", "total", "left to pay", "promised for", "created"],
    cells: (r) => [r.number, cell(r.client_name), word(ORDER_STATUS, r.status), mad(r.agreed_c), r.status === "cancelled" ? "" : mad(r.left_c), day(r.due_on), day(r.created_at)],
    href: (r) => `/admin/orders/${r.number}`,
    async more(ctx, r) {
      const [{ data: items }, { data: steps }] = await Promise.all([
        ctx.sb.from("order_items").select("label, qty, unit_c").eq("order_id", r.id).order("position").limit(15),
        ctx.sb.from("production_steps").select("step, done_at").eq("order_id", r.id).limit(200),
      ]);
      const p = progress(steps ?? []);
      const left = [...new Set((steps ?? []).filter((s) => !s.done_at).map((s) => STEP_LABEL[s.step]))];
      return [
        ...(items ?? []).map((l): [string, string] => ["item", lineText(l)]),
        ...(p.total ? [["workshop steps", `${p.done} of ${p.total} done${left.length ? `, left: ${left.join(", ")}` : ""}`] as [string, string]] : []),
      ];
    },
  },
  client: {
    title: "Clients", cap: "sales.read", from: "clients", table: "clients", key: "id", order: ["created_at", false],
    cols: "id, name, city, kind, lang, blocked, created_at", created: "created_at", search: ["name", "city"],
    heads: ["ref", "name", "city", "kind", "since"],
    cells: (r) => [r.id, cell(r.name), cell(r.city, 30), r.kind === "pro" ? "Professionnel" : "Particulier", day(r.created_at)],
    href: (r) => `/admin/clients/${r.id}`,
    async more(ctx, r) {
      const [requests, quotes, orders] = await Promise.all([
        ctx.sb.from("requests").select("number, status", { count: "exact" }).eq("client_id", r.id).order("created_at", { ascending: false }).limit(5),
        ctx.sb.from("quotes").select("number, status, total_c", { count: "exact" }).eq("client_id", r.id).order("created_at", { ascending: false }).limit(5),
        ctx.sb.from("order_list").select("number, status, left_c", { count: "exact" }).eq("client_id", r.id).order("created_at", { ascending: false }).limit(5),
      ]);
      return [
        ["requests", `${requests.count ?? 0}, latest: ${(requests.data ?? []).map((x) => `${x.number} ${word(REQUEST_STATUS, x.status)}`).join(", ") || "none"}`],
        ["quotes", `${quotes.count ?? 0}, latest: ${(quotes.data ?? []).map((x) => `${x.number} ${word(QUOTE_STATUS, x.status)} ${mad(x.total_c)}`).join(", ") || "none"}`],
        ["orders", `${orders.count ?? 0}, latest: ${(orders.data ?? []).map((x) => `${x.number} ${word(ORDER_STATUS, x.status)}, ${mad(x.left_c)} left`).join("; ") || "none"}`],
        ...(r.blocked ? [["blocked", "yes"] as [string, string]] : []),
      ];
    },
  },
  shop_order: {
    title: "Commandes du site", cap: "sales.read", from: "shop_orders", table: "shop_orders", key: "ref", order: ["created_at", false],
    cols: "id, ref, customer_name, status, payment_status, total_c, paid_c, city, lines, note, created_at",
    status: { column: "status", labels: shopLabels }, created: "created_at", search: ["ref", "customer_name", "city"],
    heads: ["ref", "client", "status", "payment", "total", "city", "created"],
    cells: (r) => [r.ref, cell(r.customer_name), word(shopLabels, r.status), word(PAYMENT_STATUS, r.payment_status), mad(r.total_c), cell(r.city, 30), day(r.created_at)],
    href: (r) => `/admin/commandes/${r.ref}`,
    async more(_ctx, r) {
      const lines = Array.isArray(r.lines) ? (r.lines as Row[]).slice(0, 15) : [];
      return [["paid", mad(r.paid_c)], ...lines.map((l): [string, string] => ["line", `${cell(l.qty ?? 1, 5)} × ${cell(l.name ?? l.label ?? l.slug)}`]), ...(r.note ? [["note", fromClient(r.note, 300)] as [string, string]] : [])];
    },
  },
  delivery: {
    title: "Livraisons", cap: "deliveries.read", from: "delivery_list", table: "deliveries", key: "id", order: ["planned_on", true],
    cols: "id, number, client_name, status, mode, planned_on, slot, city, client_city, install, courier, created_at",
    status: { column: "status", labels: DELIVERY_STATUS }, created: "created_at", due: "planned_on", late: ["planned"], search: ["number", "client_name", "city"],
    heads: ["ref", "order", "client", "status", "how", "planned for", "slot", "city", "install"],
    cells: (r) => [r.id, r.number, cell(r.client_name), word(DELIVERY_STATUS, r.status), r.mode === "courier" ? cell(r.courier, 30) || MODE_LABEL.courier : MODE_LABEL.van, day(r.planned_on), word(SLOT_LABEL, r.slot), cell(r.city ?? r.client_city, 30), r.install ? "yes" : "no"],
    href: (r) => `/admin/orders/${r.number}?tab=livraison#livraison`,
  },
  visit: {
    // not sales.read: the database shows visits to those who book them, not to the accountant (CON-434)
    title: "Rendez-vous", cap: "sales.write", from: "appointment_list", table: "appointments", key: "id", order: ["starts_at", true],
    cols: "id, kind, status, starts_at, minutes, city, client_id, client_name, request_number, report, created_at",
    status: { column: "status", labels: VISIT_STATUS }, created: "created_at", due: "starts_at", late: ["planned"], search: ["client_name", "city", "request_number"],
    heads: ["ref", "what", "client", "status", "day", "city", "request"],
    cells: (r) => [r.id, word(VISIT_KIND, r.kind), cell(r.client_name), word(VISIT_STATUS, r.status), day(r.starts_at), cell(r.city, 30), r.request_number ?? ""],
    href: (r) => (r.request_number ? `/admin/requests/${r.request_number}#visite` : `/admin/clients/${r.client_id}#visite`),
    more: async (_ctx, r) => (r.report ? [["report", cell(r.report, 400)]] : []),
  },
  product: {
    title: "Produits", cap: "sales.read", from: "products", table: "products", key: "slug", order: ["position", true],
    cols: "id, slug, category, active, name:data->>name, kind_fr:data->kind->>fr, position", search: ["slug", "category", "data->>name", "data->kind->>fr"],
    status: { column: "active", labels: { true: "En ligne", false: "Hors ligne" } },
    heads: ["ref", "name", "what", "family", "status"],
    cells: (r) => [r.slug, cell(r.name), cell(r.kind_fr), r.category, r.active ? "En ligne" : "Hors ligne"],
    href: (r) => `/admin/produits/${r.slug}`,
    async more(_ctx, r) {
      // the prices a visitor sees now, worked out by priceFor like everywhere else
      const [products, s, promotions] = await Promise.all([getProducts(), getShopSettings(), getPromotions()]);
      const p = products.find((x) => x.slug === r.slug);
      if (!p) return [["prices", "not on the shop, see its screen"]];
      const deal = { promotions, now: new Date() };
      return [
        ...p.variants.slice(0, 15).map((v): [string, string] => {
          const q = priceFor({ from: "product", product: p, variant: v.id }, s.rates, deal);
          return [`price ${cell(v.label.fr, 40)}`, `${mad(q.unit * 100)}${q.was ? ` (promotion, list price ${mad(q.was * 100)})` : ""}`];
        }),
        ["lead time", `${p.leadDays[0]} to ${p.leadDays[1]} working days`],
        ["description", cell(p.description.fr, 300)],
      ];
    },
  },
  material: {
    title: "Stock", cap: "stock.read", from: "material_list", table: "materials", key: "id", order: ["name", true],
    cols: "id, name, variant, unit, available, on_hand, reserved, min_qty, low, supplier_name",
    status: { column: "low", labels: { true: "Stock bas", false: "Assez" } }, search: ["name", "variant", "supplier_name"],
    heads: ["ref", "name", "variant", "free", "minimum", "unit", "status"],
    cells: (r) => [r.id, cell(r.name), cell(r.variant, 40), String(r.available ?? ""), String(r.min_qty), UNIT_LABEL[r.unit as Unit] ?? r.unit, r.low ? "Stock bas" : "Assez"],
    href: (r) => `/admin/stock/${r.id}`,
    more: async (_ctx, r) => [["in the workshop", String(r.on_hand)], ["reserved", String(r.reserved ?? 0)], ["supplier", cell(r.supplier_name) || "none"]],
  },
  supplier: {
    title: "Fournisseurs", cap: "purchasing.read", from: "suppliers", table: "suppliers", key: "id", order: ["name", true],
    cols: "id, name, lead_days, active, note", search: ["name"],
    status: { column: "active", labels: { true: "Actif", false: "Inactif" } },
    heads: ["ref", "name", "days to deliver", "status"],
    cells: (r) => [r.id, cell(r.name), String(r.lead_days ?? ""), r.active ? "Actif" : "Inactif"],
    href: (r) => `/admin/stock/suppliers#s-${r.id}`,
    more: async (_ctx, r) => (r.note ? [["note", cell(r.note, 300)]] : []),
  },
  purchase: {
    title: "Commandes fournisseurs", cap: "purchasing.read", from: "purchase_orders", table: "purchase_orders", key: "number", order: ["created_at", false],
    cols: "id, number, status, created_at, sent_at, expected_on, suppliers(name)",
    status: { column: "status", labels: PURCHASE_STATUS }, created: "created_at", due: "expected_on", late: ["sent", "partial"], search: ["number"],
    heads: ["ref", "supplier", "status", "sent", "expected"],
    cells: (r) => [r.number, cell(r.suppliers?.name), word(PURCHASE_STATUS, r.status), day(r.sent_at) || "no", day(r.expected_on)],
    href: (r) => `/admin/stock/commandes/${r.number}`,
    async more(ctx, r) {
      const { data } = await ctx.sb.from("purchase_lines").select("qty, received_qty, materials(name, variant)").eq("purchase_id", r.id).order("position").limit(15);
      return (data ?? []).map((l) => ["line", `${l.qty} × ${cell([l.materials?.name, l.materials?.variant].filter(Boolean).join(" "))}, ${l.received_qty} received`]);
    },
  },
  invoice: {
    title: "Factures", cap: "invoices.read", from: "invoices", table: "invoices", key: "number", order: ["created_at", false],
    cols: "id, number, kind, issued_on, ttc_c, vat_c, created_at, orders(number)", created: "issued_on", search: ["number"],
    status: { column: "kind", labels: { invoice: "Facture", credit: "Avoir" } },
    heads: ["ref", "kind", "issued", "total with VAT", "order"],
    cells: (r) => [r.number, r.kind === "credit" ? "Avoir" : "Facture", day(r.issued_on), mad(r.ttc_c), r.orders?.number ?? ""],
    href: (r) => `/admin/invoices?q=${encodeURIComponent(r.number)}`,
    more: async (_ctx, r) => [["VAT", mad(r.vat_c)], ["paid or not", `read order ${r.orders?.number ?? ""}: what is left to pay is there`]],
  },
  case: {
    title: "Dossiers SAV", cap: "sales.read", from: "aftersales_cases", table: "aftersales_cases", key: "number", order: ["created_at", false],
    cols: "id, number, kind, status, created_at, warranty_until, description, resolution, orders(number, clients(name))",
    status: { column: "status", labels: CASE_STATUS }, created: "created_at", search: ["number"],
    heads: ["ref", "client", "order", "problem", "status", "opened", "warranty until"],
    cells: (r) => [r.number, cell(r.orders?.clients?.name), r.orders?.number ?? "", word(CASE_KIND, r.kind), word(CASE_STATUS, r.status), day(r.created_at), day(r.warranty_until)],
    href: (r) => `/admin/sav/${r.number}`,
    more: async (_ctx, r) => [["description", fromClient(r.description, 500)], ...(r.resolution ? [["resolution", cell(r.resolution, 400)] as [string, string]] : [])],
  },
  review: {
    title: "Avis", cap: "sales.read", from: "reviews", table: "reviews", key: "id", order: ["created_at", false],
    cols: "id, author, stars, status, text, reply, created_at, orders(number)",
    status: { column: "status", labels: REVIEW_STATUS }, created: "created_at", search: ["author"],
    heads: ["ref", "client", "stars", "status", "order", "received"],
    cells: (r) => [r.id, cell(r.author), `${r.stars}/5`, word(REVIEW_STATUS, r.status), r.orders?.number ?? "", day(r.created_at)],
    href: () => "/admin/reviews",
    more: async (_ctx, r) => [...(r.text ? [["text", fromClient(r.text)] as [string, string]] : []), ["our reply", cell(r.reply, 300) || "none"]],
  },
} satisfies Record<string, RecordKind>;

export type KindName = keyof typeof RECORDS;
export const KINDS = Object.keys(RECORDS) as [KindName, ...KindName[]];
