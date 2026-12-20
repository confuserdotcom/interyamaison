import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { quoteFile } from "@/lib/quotes/quoteFile";

/** the quote as a PDF: opened in the browser, or saved with ?telecharger */
export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  await requireCan("sales.read");
  const t = await adminT();
  const { number } = await params;
  if (!/^DV-\d{4}-\d{4,}$/.test(number)) return new Response(t("Devis introuvable."), { status: 404 });
  const f = await quoteFile(await supabaseServer(), { number });
  if (!f) return new Response(t("Devis introuvable."), { status: 404 });
  const save = new URL(req.url).searchParams.has("telecharger");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${save ? "attachment" : "inline"}; filename="${f.name}"`,
      "Cache-Control": "no-store",
    },
  });
}
