import { adminT } from "@/lib/admin/lang-server";
import { requireCan } from "@/lib/auth/session";
import { purchasePdfName } from "@/lib/pdf/purchase";
import { PURCHASE_NUMBER } from "@/lib/stock/purchase";
import { supabaseServer } from "@/lib/supabase/server";
import { purchaseFile } from "../../file";

/** the purchase order as a PDF (it carries prices: manager only); ?telecharger saves it */
export async function GET(req: Request, { params }: { params: Promise<{ number: string }> }) {
  await requireCan("purchasing.read");
  const t = await adminT();
  const { number } = await params;
  if (!PURCHASE_NUMBER.test(number)) return new Response(t("Bon introuvable."), { status: 404 });
  const data = await purchaseFile(await supabaseServer(), number);
  if (!data) return new Response(t("Bon introuvable."), { status: 404 });
  const save = new URL(req.url).searchParams.has("telecharger");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${save ? "attachment" : "inline"}; filename="${purchasePdfName(number)}"`,
      "Cache-Control": "no-store",
    },
  });
}
