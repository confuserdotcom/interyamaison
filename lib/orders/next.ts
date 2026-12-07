// Where an order stands and the one thing to do next (admin redesign principle 1, CON-42).
// Pure: the order page passes in what it read; tests in next.test.ts.
import type { OrderStatus } from "@/lib/quotes/labels";

/** the four steps the order page's stepper shows */
export const ORDER_STAGES = [
  { key: "confirmed", label: "Confirmée" },
  { key: "production", label: "Fabrication" },
  { key: "delivery", label: "Livraison" },
  { key: "paid", label: "Payée" },
] as const;
export type OrderStage = (typeof ORDER_STAGES)[number]["key"];

export type OrderFacts = {
  status: OrderStatus;
  /** still to pay, in centimes (the courier's money already counted out) */
  left: number;
  /** collected by a courier, not yet handed to the atelier */
  held: number;
  /** deposit still missing */
  depositLeft: number;
  /** the promised date, YYYY-MM-DD, or null */
  due: string | null;
  /** today, YYYY-MM-DD, in the atelier's time zone */
  today: string;
  /** a review can be asked for (delivered, no review yet, a phone and a live tracking link) */
  reviewAsk: boolean;
};

const STAGE_OF: Record<Exclude<OrderStatus, "cancelled">, OrderStage> = {
  confirmed: "confirmed",
  in_production: "production",
  on_hold: "production",
  ready: "delivery",
  out_for_delivery: "delivery",
  delivered: "paid",
  done: "paid",
};

const delivered = (s: OrderStatus) => s === "delivered" || s === "done";

export function orderStage(o: OrderFacts): { step: OrderStage | null; finished: boolean; late: boolean } {
  if (o.status === "cancelled") return { step: null, finished: false, late: false };
  return {
    step: STAGE_OF[o.status],
    finished: delivered(o.status) && o.left <= 0 && o.held === 0,
    late: o.status === "on_hold" || (!delivered(o.status) && !!o.due && o.due < o.today),
  };
}

export type NextStep =
  | { kind: "payment"; deposit: boolean }
  | { kind: "status"; to: OrderStatus }
  | { kind: "delivery" }
  | { kind: "review" };

export function nextStep(o: OrderFacts): NextStep | null {
  if (o.status === "cancelled") return null;
  // no work starts, and nothing leaves the atelier, before the deposit is in
  if (o.depositLeft > 0) return { kind: "payment", deposit: true };
  switch (o.status) {
    case "confirmed":
    case "on_hold":
      return { kind: "status", to: "in_production" };
    case "in_production":
      return { kind: "status", to: "ready" };
    case "ready":
    case "out_for_delivery":
      return { kind: "delivery" };
  }
  if (o.left > 0) return { kind: "payment", deposit: false };
  if (o.held > 0) return null; // the courier owes it, not the client
  return o.reviewAsk ? { kind: "review" } : null;
}
