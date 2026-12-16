/**
 * What the order page says when CMI sends the client back (CON-225).
 *
 * CMI's redirect (`?paye=1` or `?paye=0`) is only the browser coming back: anyone can type it.
 * The money is real only once CMI's signed server call has been recorded (`paid_c`, ADR 0018).
 * So "received" needs the recorded amount to have gone up since the client pressed Pay:
 * `avant` is what was recorded then, in centimes, put in the return address by startCardPay.
 *
 * - received: the bank's confirmation is recorded; `amount` is what came in, in dirhams
 * - confirming: back from CMI, the confirmation is not recorded yet (it can arrive a few seconds
 *   after the client); the page asks again and never offers to pay a second time meanwhile
 * - failed: CMI sent the client back on its failure address; nothing was taken
 * - none: an ordinary visit
 */
export type PayReturn = { kind: "none" } | { kind: "failed" } | { kind: "confirming" } | { kind: "received"; amount: number };

const C = /^\d{1,12}$/;

export function payReturn(q: { paye?: string; avant?: string }, paidC: number | null): PayReturn {
  if (q.paye === "0") return { kind: "failed" };
  if (q.paye !== "1" || paidC === null) return { kind: "none" };
  // an older return address has no `avant`: anything recorded counts
  const before = q.avant && C.test(q.avant) ? Number(q.avant) : 0;
  return paidC > before ? { kind: "received", amount: (paidC - before) / 100 } : { kind: "confirming" };
}

/** how long the page waits for the bank's confirmation before saying it is late */
export const CONFIRM_EVERY_MS = 3000;
export const CONFIRM_TRIES = 10;
