// One Orders list for the atelier (CON-42 part 2).
//
// Two tables hold orders: `orders` (atelier work, from an accepted quote, amounts in centimes)
// and `shop_orders` (bought on the site). Both hold amounts in centimes (`_c`, CON-210). The list reads both, puts
// each row on one of the same stages, and merges them newest first. A web order that was turned
// into atelier work (`orders.shop_order_id`) is shown once, as the atelier order.
//
// Pure on purpose: the page does the two reads, this file decides what goes where.

import type { OrderStatus } from "@/lib/quotes/labels";

export type WebStatus = "new" | "confirmed" | "deposit_paid" | "in_production" | "ready" | "delivered" | "cancelled";
export type WebPayment = "unpaid" | "deposit_paid" | "paid" | "refunded";

/**
 * The old shop list (`/admin/commandes?statut=`) is now the Orders list filtered to the site.
 * Each old status lands on the stage that holds it; "toutes" and the rest land on "En cours".
 * Written in the view's own form (`lib/orders/view.ts`, fields in name order), so no second redirect.
 */
export function legacyShopHref(statut: string | undefined): string {
  const stage: Record<string, string> = { new: "confirm", delivered: "delivered", cancelled: "cancelled" };
  const s = statut && Object.hasOwn(stage, statut) ? stage[statut] : "open";
  return `/admin/orders?f=${encodeURIComponent(`source:site,stage:${s}`)}`;
}

/** the site's own orders, still open: where the shop's menu sends people */
export const SITE_ORDERS_HREF = legacyShopHref(undefined);

/** a web order still owes money while it is not fully paid */
export const WEB_UNPAID_PAYMENTS: readonly WebPayment[] = ["unpaid", "deposit_paid"];

export const WEB_LABEL: Record<WebStatus, string> = {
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
  ref: string; status: WebStatus; payment_status: WebPayment; payment_method: string; total_c: number; paid_c: number;
  created_at: string; customer_name: string; phone: string; city: string; has_estimate: boolean;
};

/** the columns the rows need, read by the Orders list and a client's page */
export const ATELIER_COLS = "id, number, status, left_c, held_c, due_on, created_at, client_name, client_phone";
// `orders(id)` is the atelier order a web order was turned into (CON-24). Such a web order is
// left out with `.is("orders", null)`: it is listed once, as that atelier order.
export const WEB_COLS = "ref, status, payment_status, payment_method, total_c, paid_c, created_at, customer_name, phone, city, has_estimate, orders(id)";

/** one line of the list, whatever table it came from */
export type ListRow =
  | { kind: "atelier"; key: string; number: string; href: string; created_at: string; row: AtelierRow }
  | { kind: "web"; key: string; number: string; href: string; created_at: string; row: WebRow };

export const fromAtelier = (row: AtelierRow): ListRow =>
  ({ kind: "atelier", key: `a:${row.id}`, number: row.number, href: `/admin/orders/${row.number}`, created_at: row.created_at, row });
export const fromWeb = (row: WebRow): ListRow =>
  ({ kind: "web", key: `w:${row.ref}`, number: row.ref, href: `/admin/commandes/${row.ref}`, created_at: row.created_at, row });

/** what is still to collect on a web order, in centimes; null when nothing is */
export function webLeftC(r: Pick<WebRow, "status" | "payment_status" | "total_c" | "paid_c">): number | null {
  if (r.status === "cancelled" || !WEB_UNPAID_PAYMENTS.includes(r.payment_status)) return null;
  const left = r.total_c - r.paid_c;
  return left > 0 ? left : null;
}
