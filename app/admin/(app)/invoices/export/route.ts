import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { invoicesCsv, monthRange } from "@/lib/invoices/csv";
import { invoiceFile } from "@/lib/invoices/file";
import { zip } from "@/lib/invoices/zip";
import { supabaseServer } from "@/lib/supabase/server";
import { monthInvoices } from "../rows";

/**
 * The month for the accountant: ?mois=2026-12 gives the CSV; add &zip for every PDF
 * plus the CSV in one file.
 */
export async function GET(req: Request) {
  await requireCan("export");
  const t = await adminT();
  const q = new URL(req.url).searchParams;
  const m = monthRange(q.get("mois"));
  if (!m) return new Response(t("Mois inconnu."), { status: 400 });
  const sb = await supabaseServer();
  const { rows, error } = await monthInvoices(sb, m.from, m.to);
  if (error) return new Response(t("La liste n'a pas pu être lue. Réessayez."), { status: 500 });
  const csv = Buffer.from(invoicesCsv(rows), "utf8");
  const base = `factures-${m.month}`;
  const headers = (type: string, name: string) => ({ "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" });
  if (!q.has("zip")) return new Response(new Uint8Array(csv), { headers: headers("text/csv; charset=utf-8", `${base}.csv`) });

  // a few at a time: each first read of an invoice makes and stores its PDF
  const files: { name: string; data: Uint8Array }[] = [];
  for (let k = 0; k < rows.length; k += 4) {
    const got = await Promise.all(rows.slice(k, k + 4).map((r) => invoiceFile(sb, r.number)));
    for (const f of got) if (f) files.push({ name: f.name, data: f.data });
  }
  if (files.length !== rows.length) return new Response(t("Un PDF n'a pas pu être fait. Réessayez."), { status: 500 });
  const body = zip([{ name: `${base}.csv`, data: csv }, ...files]);
  return new Response(new Uint8Array(body), { headers: headers("application/zip", `${base}.zip`) });
}
