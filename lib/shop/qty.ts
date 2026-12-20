/** the most of one piece in an order; the server refuses more (checkoutSchema) */
export const MAX_QTY = 20;

/** What a typed quantity means: a number from 1 to MAX_QTY, or null while it is not one yet. More than the most counts as the most, and says so. */
export function readQty(raw: string): { qty: number | null; over: boolean } {
  const n = Number(raw.replace(/\D/g, ""));
  if (!n) return { qty: null, over: false };
  return { qty: Math.min(MAX_QTY, n), over: n > MAX_QTY };
}
