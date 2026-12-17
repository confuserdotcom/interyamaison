import "server-only";
import { supabaseService } from "@/lib/supabase/service";

/*
 * The private bucket of issued invoices, as PDF.
 *
 * The gate: invoiceFile() first reads the invoice with the caller's own rights; only an invoice
 * that person may see gives the id and the path used here. The path is written on the invoice
 * here and nowhere else, once: the team cannot change an issued invoice.
 */

const BUCKET = "invoices";

/** null when the file is missing */
export async function readInvoicePdf(path: string): Promise<Buffer | null> {
  const { data } = await supabaseService().storage.from(BUCKET).download(path);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

/**
 * Keeps the PDF of an invoice. `lost` says the invoice already names a file that went missing:
 * it is put back in place. Two first readers at once: the second upload is refused, and that is fine.
 */
export async function keepInvoicePdf(invoiceId: string, path: string, pdf: Buffer, lost: boolean): Promise<void> {
  const db = supabaseService();
  const { error } = await db.storage.from(BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: lost });
  if (!error && !lost) await db.from("invoices").update({ pdf_path: path }).eq("id", invoiceId).is("pdf_path", null);
}
