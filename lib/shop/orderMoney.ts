/**
 * The one place web-order money changes unit (CON-210, ADR 0022).
 *
 * The shop prices in whole dirhams: `priceFor`, the cart, its lines and `totals` never change.
 * `shop_orders` stores centimes (`subtotal_c`, `delivery_c`, `total_c`, `deposit_c`, `paid_c`), like
 * every other table that holds money. Going from one to the other happens here and nowhere else,
 * so a `* 100` or `/ 100` elsewhere in the shop is a bug to look at.
 */
import type { Totals } from "./order";

/** the money columns of a web order, in centimes */
export type OrderMoneyC = { subtotal_c: number; delivery_c: number; total_c: number; deposit_c: number; paid_c: number };

/** whole dirhams (the cart's unit) to centimes (the database's) */
export const dhToC = (dh: number): number => Math.round(dh * 100);

/** centimes to dirhams, for the client's pages that show the cart's own unit */
export const cToDh = (c: number): number => c / 100;

/** what the checkout stores for a new order: its totals, nothing paid yet */
export function orderMoneyC(t: Pick<Totals, "subtotal" | "delivery" | "total" | "deposit">): OrderMoneyC {
  return { subtotal_c: dhToC(t.subtotal), delivery_c: dhToC(t.delivery), total_c: dhToC(t.total), deposit_c: dhToC(t.deposit), paid_c: 0 };
}

/** a stored order's totals in the cart's unit, as the order page and the confirmation show them */
export function orderTotals(o: Omit<OrderMoneyC, "paid_c"> & { has_estimate: boolean }): Totals {
  const deposit = cToDh(o.deposit_c);
  return {
    subtotal: cToDh(o.subtotal_c), delivery: cToDh(o.delivery_c), total: cToDh(o.total_c), deposit,
    balance: cToDh(o.total_c - o.deposit_c), custom: deposit > 0, estimate: o.has_estimate,
  };
}
