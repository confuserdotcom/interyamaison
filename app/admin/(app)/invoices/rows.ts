import "server-only";
import type { CsvInvoice } from "@/lib/invoices/csv";
import type { supabaseServer } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;

/** a month's invoices and credit notes, in number order, as the list and the exports show them */
export async function monthInvoices(sb: Sb, from: string, to: string): Promise<{ rows: CsvInvoice[]; error: boolean }> {
  const { data, error } = await sb.from("invoices")
    .select("id, number, kind, issued_on, buyer, ht_c, vat_c, ttc_c, credits, reason, orders(number)")
    .gte("issued_on", from).lte("issued_on", to)
    .order("kind").order("number").limit(2000);
  const all = data ?? [];
  const numberOf = new Map(all.map((i) => [i.id, i.number]));
  // a credit note may cancel an invoice from an earlier month
  const outside = [...new Set(all.map((i) => i.credits).filter((c): c is string => !!c && !numberOf.has(c)))];
  if (outside.length) {
    const { data: old } = await sb.from("invoices").select("id, number").in("id", outside);
    for (const o of old ?? []) numberOf.set(o.id, o.number);
  }
  const rows = all.map((i) => {
    const b = (i.buyer ?? {}) as { name?: string; ice?: string };
    return {
      number: i.number, kind: i.kind, issued_on: i.issued_on, order: i.orders?.number ?? "", buyer: b.name ?? "", ice: b.ice || null,
      ht_c: Number(i.ht_c), vat_c: Number(i.vat_c), ttc_c: Number(i.ttc_c),
      credits: i.credits ? numberOf.get(i.credits) ?? null : null, reason: i.reason,
    };
  });
  return { rows, error: !!error };
}
