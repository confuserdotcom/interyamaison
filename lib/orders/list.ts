// One Orders list for the atelier (CON-42 part 2).
//
// Two tables hold orders: `orders` (atelier work, from an accepted quote, amounts in centimes)
// and `shop_orders` (bought on the site, amounts in whole dirhams). The list reads both, puts
// each row on one of the same stages, and merges them newest first. A web order that was turned
// into atelier work (`orders.shop_order_id`) is shown once, as the atelier order.
//
// Pure on purpose: the page does the two reads, this file decides what goes where.

import type { OrderStatus } from "@/lib/quotes/labels";

export type WebStatus = "new" | "confirmed" | "deposit_paid" | "in_production" | "ready" | "delivered" | "cancelled";
export type WebPayment = "unpaid" | "deposit_paid" | "paid" | "refunded";

export const STAGES = {
  open: { label: "En cours", en: "Open" },
  confirm: { label: "À confirmer", en: "To confirm" },
  unpaid: { label: "À encaisser", en: "To collect" },
  delivered: { label: "Livrées", en: "Delivered" },
  cancelled: { label: "Annulées", en: "Cancelled" },
} as const;
export type Stage = keyof typeof STAGES;
export const isStage = (x: unknown): x is Stage => typeof x === "string" && Object.hasOwn(STAGES, x);
/** the old atelier tabs used the same names, so `?tab=` links keep working */
export const stageOf = (sp: { stage?: string; tab?: string }): Stage =>
  isStage(sp.stage) ? sp.stage : isStage(sp.tab) ? sp.tab : "open";

const ATELIER: Record<Stage, readonly OrderStatus[]> = {
  open: ["confirmed", "in_production", "ready", "out_for_delivery", "on_hold"],
  // atelier orders are confirmed when they are made from an accepted quote
  confirm: [],
  unpaid: ["confirmed", "in_production", "ready", "out_for_delivery", "delivered", "done", "on_hold"],
  delivered: ["delivered", "done"],
  cancelled: ["cancelled"],
};
const WEB: Record<Stage, readonly WebStatus[]> = {
  open: ["new", "confirmed", "deposit_paid", "in_production", "ready"],
  confirm: ["new"],
  unpaid: ["new", "confirmed", "deposit_paid", "in_production", "ready", "delivered"],
  delivered: ["delivered"],
  cancelled: ["cancelled"],
};
/** the statuses each table is read with, for one stage */
export const atelierStatuses = (s: Stage) => ATELIER[s];
export const webStatuses = (s: Stage) => WEB[s];
/** where an order came from: atelier work, the site, or both (`?source=`, CON-82) */
export type Source = "all" | "atelier" | "site";
export const SOURCES = {
  all: { label: "Toutes", en: "All" },
  atelier: { label: "Atelier", en: "Atelier" },
  site: { label: "Site", en: "Website" },
} as const satisfies Record<Source, { label: string; en: string }>;
export const sourceOf = (x: unknown): Source => (x === "atelier" || x === "site" ? x : "all");

/**
 * The old shop list (`/admin/commandes?statut=`) is now the Orders list filtered to the site.
 * Each old status lands on the stage that holds it; "toutes" and the rest land on "En cours".
 */
export function legacyShopHref(statut: string | undefined): string {
  const stage: Partial<Record<string, Stage>> = { new: "confirm", delivered: "delivered", cancelled: "cancelled" };
  const s = statut && Object.hasOwn(stage, statut) ? stage[statut] : undefined;
  return `/admin/orders?source=site${s ? `&stage=${s}` : ""}`;
}

/** "À encaisser" also needs money left: atelier `left_c > 0`, web not fully paid */
export const WEB_UNPAID_PAYMENTS: readonly WebPayment[] = ["unpaid", "deposit_paid"];

const WEB_LABEL: Record<WebStatus, string> = {
  new: "Nouvelle", confirmed: "Confirmée", deposit_paid: "Acompte reçu", in_production: "En fabrication",
  ready: "Prête", delivered: "Livrée", cancelled: "Annulée",
};
const WEB_PILL: Record<WebStatus, string> = {
  new: "pill pill-brass", confirmed: "pill", deposit_paid: "pill pill-ok", in_production: "pill",
  ready: "pill pill-ok", delivered: "pill pill-ok", cancelled: "pill pill-bad",
};
export const webStatusLabel = (s: WebStatus) => WEB_LABEL[s];
export const webPill = (s: WebStatus) => WEB_PILL[s];

export type AtelierRow = {
  id: string; number: string; status: OrderStatus; left_c: number; held_c: number;
  due_on: string | null; created_at: string; client_name: string; client_phone: string | null;
};
export type WebRow = {
  ref: string; status: WebStatus; payment_status: WebPayment; payment_method: string; total: number; paid: number;
  created_at: string; customer_name: string; phone: string; city: string; has_estimate: boolean;
};

/** the columns the rows need, read by the Orders list and a client's page */
export const ATELIER_COLS = "id, number, status, left_c, held_c, due_on, created_at, client_name, client_phone";
// `orders(id)` is the atelier order a web order was turned into (CON-24). Such a web order is
// left out with `.is("orders", null)`: it is listed once, as that atelier order.
export const WEB_COLS = "ref, status, payment_status, payment_method, total, paid, created_at, customer_name, phone, city, has_estimate, orders(id)";

/** one line of the list, whatever table it came from */
export type ListRow =
  | { kind: "atelier"; key: string; number: string; href: string; created_at: string; row: AtelierRow }
  | { kind: "web"; key: string; number: string; href: string; created_at: string; row: WebRow };

export const fromAtelier = (row: AtelierRow): ListRow =>
  ({ kind: "atelier", key: `a:${row.id}`, number: row.number, href: `/admin/orders/${row.number}`, created_at: row.created_at, row });
export const fromWeb = (row: WebRow): ListRow =>
  ({ kind: "web", key: `w:${row.ref}`, number: row.ref, href: `/admin/commandes/${row.ref}`, created_at: row.created_at, row });

/** what is still to collect on a web order, in dirhams; null when nothing is */
export function webLeft(r: Pick<WebRow, "status" | "payment_status" | "total" | "paid">): number | null {
  if (r.status === "cancelled" || !WEB_UNPAID_PAYMENTS.includes(r.payment_status)) return null;
  const left = r.total - r.paid;
  return left > 0 ? left : null;
}

/**
 * Newest first, one page. Each table was read with `limit = page * size + 1`, so the first
 * `page * size` rows of the merge are exact and one more row anywhere means there is a next page.
 */
export function mergePage(atelier: AtelierRow[], web: WebRow[], page: number, size: number) {
  const all = [...atelier.map(fromAtelier), ...web.map(fromWeb)]
    .sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.key < b.key ? -1 : 1));
  const start = (page - 1) * size;
  return { items: all.slice(start, start + size), more: all.length > start + size };
}

/** `ilike` filter for web orders: reference, name or phone. Same cleaning as the atelier search. */
export function webSearchFilter(q: string): string | null {
  const s = q.replace(/[,()*%\\:"]/g, " ").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!s) return null;
  const parts = [`ref.ilike.*${s}*`, `customer_name.ilike.*${s}*`, `email.ilike.*${s}*`];
  const digits = s.replace(/\D/g, "");
  if (digits.length >= 4 && /^[\d\s+.-]+$/.test(s)) parts.push(`phone.ilike.*${digits.replace(/^0+/, "")}*`);
  return parts.join(",");
}
