// How an invoice is read with the money received on its order: the Invoices list and Today.
import type { InvoiceRow } from "./view";

// `order_list` adds up the payments ledger (`order_money`): what was received, held and is left
const OWN = "id, number, kind, issued_on, created_at, buyer, ttc_c, credits, payment_id, payment:payments(voided_at)";
const LEDGER = "number, status, client_id, client_name, client_phone, paid_c, held_c, left_c";
export const INVOICE_COLS = `${OWN}, order:order_list(${LEDGER})` as const;
/** the same for a query that filters on the order: PostgREST reads a filter on "order" as the sort */
export const OWED_COLS = `${OWN}, ledger:order_list!inner(${LEDGER})` as const;

export type RawInvoice = Omit<InvoiceRow, "buyer" | "order"> & {
  buyer: unknown;
  // a view's columns are typed as nullable; an order always has these
  order: { [K in keyof NonNullable<InvoiceRow["order"]>]: NonNullable<InvoiceRow["order"]>[K] | null } | null;
};

/** one row as the database answers it, its amounts as numbers */
export function toInvoiceRow(r: RawInvoice): InvoiceRow {
  const o = r.order;
  return {
    ...r,
    buyer: (r.buyer ?? {}) as InvoiceRow["buyer"],
    ttc_c: Number(r.ttc_c),
    order: o?.number && o.client_id && o.status
      ? { number: o.number, status: o.status, client_id: o.client_id, client_name: o.client_name ?? "", client_phone: o.client_phone, paid_c: Number(o.paid_c), held_c: Number(o.held_c), left_c: Number(o.left_c) }
      : null,
  };
}
