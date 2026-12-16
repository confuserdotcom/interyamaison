// The Invoices list as a view (CON-174, ADR 0007): filter, search, sort and group in the address,
// worked out here on plain rows so the page only reads and draws. Pure: every rule has a test.
//
// An issued invoice never changes, so whether it is paid is not on it (`paid_c` is a copy from the
// day it was issued). It is read from the payments ledger through `order_list`, the same figures as
// Orders and the order page:
//   - an invoice for the whole order follows the money received on that order. An order has one such
//     live invoice at most, and then no per-payment ones (`issue_invoice`), so nothing counts twice;
//   - an invoice for one payment was made from money received: paid, unless that payment was voided;
//   - an invoice with a credit note is cancelled. It is owed nothing, and so is the credit note.
//
// When the database does not show this person the order, the money cannot be worked out: the invoice
// is listed as `unknown`, with no amount, and the page says the totals leave it out. Never a guess.

import { z } from "zod";
import { defineView, type ViewQuery, writeView } from "@/lib/admin/views/query";
import { hits } from "@/lib/admin/views/search";
import { monthRange } from "./csv";

/**
 * Where an invoice stands, in the order the list shows them. Credit notes are their own kind;
 * `unknown` is an invoice whose order this person may not read.
 */
export const INVOICE_STATES = ["unpaid", "partial", "unknown", "paid", "cancelled", "credit"] as const;
export type InvoiceState = (typeof INVOICE_STATES)[number];
/** why the amount due is not simply the invoice less the money received, or what needs a credit note */
export type InvoiceNote = "courier" | "order-cancelled" | "price-changed" | "payment-voided";

export const invoicesView = defineView({
  layouts: ["list"],
  filters: {
    state: z.enum(INVOICE_STATES),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
    // the client's id
    client: z.guid(),
  },
  sorts: ["issued", "due"],
  groups: ["state", "month", "client"],
  defaults: { view: "list", sort: "-issued", group: "state" },
});

/** one row as the page reads it, amounts in centimes */
export type InvoiceRow = {
  id: string;
  number: string;
  kind: "invoice" | "credit";
  issued_on: string;
  created_at: string;
  buyer: { name?: string; ice?: string };
  ttc_c: number;
  /** on a credit note: the id of the invoice it cancels */
  credits: string | null;
  payment_id: string | null;
  /** from `order_list`: received (refunds taken off), held by a courier, left on the agreed price */
  order: { number: string; status: string; client_id: string; client_name: string; client_phone: string | null; paid_c: number; held_c: number; left_c: number } | null;
  payment: { voided_at: string | null } | null;
};

export type InvoiceItem = {
  id: string;
  number: string;
  issuedOn: string;
  createdAt: string;
  month: string;
  /** null when this person may not read the order */
  order: string | null;
  clientId: string | null;
  client: string;
  /** the client's phone, for search; null when this person may not read the order */
  phone: string | null;
  /** the name and ICE printed on the invoice, which may differ from the client's card today */
  buyer: string;
  ice: string;
  ttcC: number;
  /** still to collect on this invoice; 0 when unknown, see `state` */
  dueC: number;
  state: InvoiceState;
  note: InvoiceNote | null;
  /** the credit note that cancelled this invoice, or the invoice this credit note cancels */
  link: string | null;
};

function money(r: InvoiceRow): Pick<InvoiceItem, "state" | "dueC" | "note"> {
  if (r.payment && !r.payment.voided_at) return { state: "paid", dueC: 0, note: null };
  const o = r.order;
  if (!o || (r.payment_id && !r.payment)) return { state: "unknown", dueC: 0, note: null };
  const closed = o.status === "cancelled";
  // a cancelled order has nothing left to collect: the rule of Orders and of the dashboard
  const orderLeft = closed ? 0 : Math.max(0, o.left_c);
  if (r.payment) return { state: "unpaid", dueC: Math.min(r.ttc_c, orderLeft), note: "payment-voided" };
  if (o.paid_c >= r.ttc_c) return { state: "paid", dueC: 0, note: null };
  const left = Math.max(0, r.ttc_c - o.paid_c - o.held_c);
  const agreed = o.paid_c + o.held_c + o.left_c;
  return {
    state: o.paid_c > 0 ? "partial" : "unpaid",
    // the price can change after the invoice: the client never owes more than the order has left
    dueC: Math.min(left, orderLeft),
    note: closed ? "order-cancelled" : agreed !== r.ttc_c ? "price-changed" : o.held_c > 0 ? "courier" : null,
  };
}

export function toInvoiceItems(rows: readonly InvoiceRow[]): InvoiceItem[] {
  const numberOf = new Map(rows.map((r) => [r.id, r.number]));
  // a credit note is always newer than its invoice, so reading newest first never misses one
  const creditOf = new Map(rows.flatMap((r) => (r.credits ? [[r.credits, r.number] as const] : [])));
  const none = { dueC: 0, note: null };
  return rows.map((r) => {
    const credit = r.kind === "credit";
    const link = credit ? (numberOf.get(r.credits ?? "") ?? null) : (creditOf.get(r.id) ?? null);
    return {
      id: r.id,
      number: r.number,
      issuedOn: r.issued_on,
      createdAt: r.created_at,
      month: r.issued_on.slice(0, 7),
      order: r.order?.number ?? null,
      clientId: r.order?.client_id ?? null,
      client: r.order?.client_name ?? "",
      phone: r.order?.client_phone ?? null,
      buyer: r.buyer.name || (r.order?.client_name ?? ""),
      ice: r.buyer.ice ?? "",
      ttcC: r.ttc_c,
      link,
      ...(credit ? { state: "credit" as const, ...none } : link ? { state: "cancelled" as const, ...none } : money(r)),
    };
  });
}

const FACT: Record<string, (i: InvoiceItem) => string> = { state: (i) => i.state, month: (i) => i.month, client: (i) => i.clientId ?? "none" };

/** filtered and sorted; ties fall back to the newest, then the number, so the order never shuffles */
export function selectInvoices(items: readonly InvoiceItem[], query: ViewQuery): InvoiceItem[] {
  const out = items.filter(
    (i) =>
      hits(query.q, [i.number, i.order, i.client, i.buyer, i.ice], i.phone) &&
      Object.entries(query.f).every(([k, vs]) => !FACT[k] || vs.includes(FACT[k](i))),
  );
  const sign = query.sort.dir === "asc" ? 1 : -1;
  const at = (i: InvoiceItem) => `${i.issuedOn} ${i.createdAt} ${i.number}`;
  const older = (a: InvoiceItem, b: InvoiceItem) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0);
  return out.sort((a, b) => (query.sort.key === "due" ? sign * (a.dueC - b.dueC) || -older(a, b) : sign * older(a, b)));
}

export type InvoiceSection = { key: string; label: string | null; rows: InvoiceItem[]; dueC: number };

/**
 * States in their own order, months newest first, clients in the order they first appear (so the
 * sort chosen orders them too). `label` is the client's name for a client section, null otherwise.
 */
export function groupInvoices(items: readonly InvoiceItem[], group: string | null): InvoiceSection[] {
  const fact = group ? FACT[group] : undefined;
  const by = new Map<string, InvoiceSection>();
  for (const i of items) {
    const key = fact ? fact(i) : "all";
    const s = by.get(key) ?? { key, label: group === "client" ? i.client || null : null, rows: [], dueC: 0 };
    s.rows.push(i);
    s.dueC += i.dueC;
    by.set(key, s);
  }
  const sections = [...by.values()];
  const rank = (s: InvoiceSection) => INVOICE_STATES.indexOf(s.key as InvoiceState);
  if (group === "state") return sections.sort((a, b) => rank(a) - rank(b));
  if (group === "month") return sections.sort((a, b) => (a.key < b.key ? 1 : -1));
  return sections;
}

/** the line above the list; `unknown` says how many invoices the money leaves out */
export function invoiceTotals(items: readonly InvoiceItem[]) {
  const credits = items.filter((i) => i.state === "credit").length;
  return { invoices: items.length - credits, credits, unknown: items.filter((i) => i.state === "unknown").length, dueC: items.reduce((n, i) => n + i.dueC, 0) };
}

/** the accounting month above the list: the one filtered (the newest of several), else this month */
export const shownMonth = (query: ViewQuery, now: string): string => query.f.month?.at(-1) ?? now;

/**
 * Links from before the views: `?mois=2026-11` and `?type=facture|avoir` become the same filters.
 * Without a valid month the old page showed the current one (`now`), so the link keeps it. Returns
 * the new query string, or null when the address is already in the new form.
 */
export function legacyInvoicesQuery(sp: Record<string, string | string[] | undefined>, now: string): string | null {
  if (sp.mois === undefined && sp.type === undefined) return null;
  const month = monthRange(typeof sp.mois === "string" ? sp.mois : null)?.month ?? now;
  const f: Record<string, string[]> = { month: [month] };
  if (sp.type === "avoir") f.state = ["credit"];
  if (sp.type === "facture") f.state = INVOICE_STATES.filter((s) => s !== "credit");
  return writeView(invoicesView, { view: "list", q: "", f, sort: invoicesView.defaultSort, group: invoicesView.defaults.group });
}
