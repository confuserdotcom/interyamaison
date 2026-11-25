import { cmiConfig, cmiVerify } from "@/lib/payments/cmi";
import { supabaseService } from "@/lib/supabase/service";

/**
 * CMI calls this server to server after a card payment. The answer must be
 * "ACTION=POSTAUTH" to accept; anything else tells CMI to cancel.
 */
export async function POST(req: Request) {
  const cfg = cmiConfig();
  if (!cfg) return new Response("FAILURE", { status: 503 });
  const form = await req.formData();
  const posted = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
  const { valid, approved } = cmiVerify(posted, cfg.storeKey);
  const ref = posted.oid ?? "";
  const amount = Math.round(Number(posted.amount ?? 0));
  const sb = supabaseService();
  await sb.from("integration_events").insert({
    service: "cmi", direction: "in", kind: "payment", ok: approved, external_id: posted.TransId || `${ref}-${Date.now()}`,
    detail: { ref, amount, valid, code: posted.ProcReturnCode ?? null, response: posted.Response ?? null },
  });
  if (!valid) return new Response("FAILURE", { status: 400 });
  if (!approved) return new Response("APPROVED", { status: 200 }); // acknowledged, not accepted
  const { data: o } = await sb.from("shop_orders").select("total, deposit, paid").eq("ref", ref).maybeSingle();
  if (!o) return new Response("FAILURE", { status: 404 });
  const paid = o.paid + amount;
  await sb.from("shop_orders").update({ paid, payment_status: paid >= o.total ? "paid" : "deposit_paid", ...(paid >= o.deposit ? { status: "deposit_paid" as const } : {}) }).eq("ref", ref);
  return new Response("ACTION=POSTAUTH", { status: 200 });
}
