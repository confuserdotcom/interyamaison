// Today's to-do list (CON-40): everything that waits on the atelier, in one ranked list instead
// of nine cards. Late first, then what is due today, then what comes soon. Pure, so it is tested
// without a database (today.test.ts); the page gathers the rows and turns them into tasks.
import type { OrderStatus } from "@/lib/quotes/labels";
import { addDays } from "@/lib/visits/plan";
import { fr } from "./i18n/core";

export type TaskKind = "request" | "callback" | "quote" | "shop" | "delivery" | "order" | "invoice" | "sav" | "review" | "stock";

export type Task = {
  key: string;
  kind: TaskKind;
  /** who or what it is about: a client, a material */
  who: string;
  /** what to do, in a few words */
  what: string;
  href: string;
  /** when it is due (ISO); null when it simply waits on us */
  at: string | null;
  /** the page decides lateness by kind (a request waits too long, a delivery date passed) */
  late: boolean;
  /** a phone number for the quick call and WhatsApp buttons */
  phone?: string | null;
};

export type Bucket = "late" | "today" | "soon";
export const BUCKETS: Bucket[] = ["late", "today", "soon"];

/** at the same time: a client waiting, then the work promised, then paperwork, then stock */
const WEIGHT: Record<TaskKind, number> = { request: 0, callback: 1, shop: 2, delivery: 3, order: 4, quote: 5, invoice: 6, sav: 7, review: 8, stock: 9 };

export function bucketOf(t: Task, _now: Date, dayEnd: Date): Bucket {
  if (t.late) return "late";
  if (t.at === null || new Date(t.at).getTime() < dayEnd.getTime()) return "today";
  return "soon";
}

export function rankTasks(tasks: Task[], now: Date, dayEnd: Date): { bucket: Bucket; tasks: Task[] }[] {
  const time = (t: Task) => (t.at === null ? Infinity : new Date(t.at).getTime());
  const order = (a: Task, b: Task) => time(a) - time(b) || WEIGHT[a.kind] - WEIGHT[b.kind] || a.key.localeCompare(b.key);
  return BUCKETS.map((bucket) => ({ bucket, tasks: tasks.filter((t) => bucketOf(t, now, dayEnd) === bucket).sort(order) }))
    .filter((g) => g.tasks.length > 0);
}

/** an order still in the atelier's hands, and what moves it on; shown through t() */
export const ORDER_TODO: Partial<Record<OrderStatus, string>> = {
  confirmed: fr("Lancer la commande {n}"),
  in_production: fr("Finir la commande {n}"),
  on_hold: fr("Débloquer la commande {n}, en attente"),
  ready: fr("Livrer la commande {n}"),
  out_for_delivery: fr("Confirmer la livraison de la commande {n}"),
};

/**
 * When an unpaid invoice is worth a call (CON-340). `wait` is the atelier's own "Soldes dus" delay,
 * in days. Late: the client has had the piece that long. Before the invoice itself is that old, it
 * only comes up "soon", on the day it reaches it (`on`).
 */
export function invoiceDue(i: { issuedOn: string; deliveredOn: string | null; wait: number; today: string }): { late: boolean; on: string | null } {
  if (i.deliveredOn && addDays(i.deliveredOn, i.wait) <= i.today) return { late: true, on: i.deliveredOn };
  const on = addDays(i.issuedOn, i.wait);
  return { late: false, on: on > i.today ? on : null };
}

/** rows of a group shown at once; one or two more are not worth a tap */
const FIRST = 10;
export function fold<R>(rows: R[]): { first: R[]; rest: R[] } {
  return rows.length <= FIRST + 2 ? { first: rows, rest: [] } : { first: rows.slice(0, FIRST), rest: rows.slice(FIRST) };
}
