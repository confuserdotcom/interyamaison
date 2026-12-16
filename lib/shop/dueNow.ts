/**
 * What a web order asks the client to pay now (CON-221). Not a price: the price is fixed by
 * `priceFor` when the order is placed; this only says which part of it is still owed.
 *
 * - The deposit, less what is paid, until the deposit is covered.
 * - Then what is left of the total.
 * - Nothing once the total is covered (staff may record more by hand: never negative).
 *
 * The same "left to pay" figure `record_shop_cmi_payment` checks (ADR 0018), so the page never
 * offers an amount the callback would refuse. Any one unit in, the same unit out: the client's
 * pages pass the cart's dirhams (`orderTotals`), the card payment passes centimes.
 */
export type DueStage = "deposit" | "balance" | "full" | "paid";

export function dueNow(o: { total: number; deposit: number; paid: number }): { amount: number; stage: DueStage } {
  const left = Math.max(0, o.total - o.paid);
  if (left === 0) return { amount: 0, stage: "paid" };
  if (o.deposit > 0 && o.paid < o.deposit) return { amount: Math.min(o.deposit - o.paid, left), stage: "deposit" };
  return { amount: left, stage: o.paid > 0 ? "balance" : "full" };
}
