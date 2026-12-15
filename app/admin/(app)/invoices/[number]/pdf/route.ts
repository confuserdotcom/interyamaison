import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { INVOICE_NUMBER, invoiceFile } from "@/lib/invoices/file";
import { supabaseServer } from "@/lib/supabase/server";

/** an invoice or credit note as its stored PDF: opened in the browser, or saved with ?telecharger */
export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  const t = await adminT();
  await requireCan("invoices.read", "payments.write");
  const { number } = await params;
  if (!INVOICE_NUMBER.test(number)) return new Response(t("Facture introuvable."), { status: 404 });
  const f = await invoiceFile(await supabaseServer(), number);
  if (!f) return new Response(t("Facture introuvable."), { status: 404 });
  const save = new URL(req.url).searchParams.has("telecharger");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${save ? "attachment" : "inline"}; filename="${f.name}"`,
      "Cache-Control": "no-store",
    },
  });
}
