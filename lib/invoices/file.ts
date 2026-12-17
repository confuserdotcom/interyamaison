import "server-only";
import { invoicePdfName } from "@/lib/pdf/names";
import { type InvoiceBuyer, type InvoiceLine, type InvoicePdfData, type InvoiceSeller, invoicePdf } from "@/lib/pdf/invoice";
import { keepInvoicePdf, readInvoicePdf } from "@/lib/server/privileged/invoiceFiles";
import type { supabaseServer } from "@/lib/supabase/server";

type Sb = Awaited<ReturnType<typeof supabaseServer>>;
export const INVOICE_NUMBER = /^(F|AV)-\d{4}-\d{4,}$/;

/** the stored row, as the PDF needs it, read with the caller's rights */
export async function invoiceData(sb: Sb, number: string): Promise<{ id: string; pdf_path: string | null; d: InvoicePdfData } | null> {
  const { data: inv } = await sb.from("invoices")
    .select("id, number, kind, lang, issued_on, reason, seller, buyer, ht_c, vat_c, ttc_c, paid_c, pdf_path, credits, payment_id, orders(number)")
    .eq("number", number).maybeSingle();
  if (!inv?.orders) return null;
  const [{ data: lines }, { data: credited }, { data: pay }] = await Promise.all([
    sb.from("invoice_lines").select("position, label, detail, qty, unit_ht_c, discount_ht_c, vat_bp, ht_c, vat_c, ttc_c").eq("invoice_id", inv.id).order("position"),
    inv.credits ? sb.from("invoices").select("number, issued_on").eq("id", inv.credits).maybeSingle() : Promise.resolve({ data: null }),
    inv.payment_id ? sb.from("payments").select("method").eq("id", inv.payment_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  return {
    id: inv.id, pdf_path: inv.pdf_path,
    d: {
      number: inv.number, kind: inv.kind, lang: inv.lang, issuedOn: inv.issued_on, orderNumber: inv.orders.number,
      credits: credited ? { number: credited.number, issuedOn: credited.issued_on } : null, reason: inv.reason,
      // a credit note for a payment invoice keeps no method: it cancels, it does not collect
      method: inv.kind === "invoice" ? pay?.method ?? null : null,
      seller: inv.seller as InvoiceSeller, buyer: inv.buyer as InvoiceBuyer, lines: (lines ?? []) as InvoiceLine[],
      ht_c: Number(inv.ht_c), vat_c: Number(inv.vat_c), ttc_c: Number(inv.ttc_c), paid_c: Number(inv.paid_c),
    },
  };
}

/**
 * The invoice as its PDF. Made once, then kept: an issued invoice must read the same
 * in ten years, whatever later changes to the layout. The first reader stores it.
 */
export async function invoiceFile(sb: Sb, number: string): Promise<{ name: string; data: Buffer; number: string } | null> {
  if (!INVOICE_NUMBER.test(number)) return null;
  const x = await invoiceData(sb, number);
  if (!x) return null;
  const name = invoicePdfName(number);
  if (x.pdf_path) {
    const kept = await readInvoicePdf(x.pdf_path);
    if (kept) return { name, data: kept, number };
    // the stored file went missing: make it again rather than fail
  }
  const data = await invoicePdf(x.d);
  await keepInvoicePdf(x.id, `${x.d.issuedOn.slice(0, 4)}/${name}`, data, !!x.pdf_path);
  return { name, data, number };
}
