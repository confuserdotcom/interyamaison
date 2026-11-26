import { CMI_ANSWER, cmiConfig, readCmiCallback } from "@/lib/payments/cmi";
import { supabaseService } from "@/lib/supabase/service";

const text = (s: string, status = 200) => new Response(s, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * CMI calls this server to server after a card payment on a web-shop order
 * (shop_orders, oid = the order ref). Quote and order payments go through
 * /api/cmi/callback instead. The signature is checked; an approved payment is
 * recorded once (by CMI's transaction id, unique in integration_events); only
 * then is the money taken (POSTAUTH). Anything else takes nothing.
 */
export async function POST(req: Request) {
  const cfg = cmiConfig();
  if (!cfg) return text("off", 404);
  let body: Record<string, string>;
  try {
    const f = await req.formData();
    body = Object.fromEntries([...f.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
  } catch {
    return text(CMI_ANSWER.refuse, 400);
  }
  const r = readCmiCallback(cfg, body);
  const sb = supabaseService();
  const log = (ok: boolean, detail: Record<string, string>, externalId?: string) =>
    sb.from("integration_events").insert({ service: "cmi", direction: "in", kind: "payment", ok, external_id: externalId ?? null, detail });

  if (r.kind === "bad_signature") {
    await log(false, { reason: "bad_signature", shop: "1", oid: String(body.oid ?? "").slice(0, 64) });
    return text(CMI_ANSWER.refuse);
  }
  if (r.kind === "declined") {
    await log(false, { reason: "declined", shop: "1", oid: r.oid, code: String(body.ProcReturnCode ?? "").slice(0, 8) });
    return text(CMI_ANSWER.ack);
  }
  const { data: o } = await sb.from("shop_orders").select("total, deposit, paid").eq("ref", r.oid).maybeSingle();
  if (!o) {
    await log(false, { reason: "unknown_order", shop: "1", oid: r.oid }, r.transId);
    return text(CMI_ANSWER.refuse);
  }
  // shop amounts are whole dirhams
  const amount = Math.round(r.amountC / 100);
  if (amount <= 0 || amount > o.total - o.paid) {
    await log(false, { reason: "amount", shop: "1", oid: r.oid, amount_c: String(r.amountC) });
    return text(CMI_ANSWER.refuse);
  }
  const { error } = await log(true, { shop: "1", oid: r.oid, amount_c: String(r.amountC) }, r.transId);
  // a repeated call for the same transaction is already recorded: take it, but count it once
  if (error) return text(error.code === "23505" ? CMI_ANSWER.capture : CMI_ANSWER.refuse);
  const paid = o.paid + amount;
  await sb.from("shop_orders")
    .update({ paid, payment_status: paid >= o.total ? "paid" : "deposit_paid", ...(paid >= o.deposit ? { status: "deposit_paid" as const } : {}) })
    .eq("ref", r.oid);
  return text(CMI_ANSWER.capture);
}
