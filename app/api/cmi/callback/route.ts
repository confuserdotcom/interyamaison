import { CMI_ANSWER, cmiConfig, readCmiCallback } from "@/lib/payments/cmi";
import { supabaseService } from "@/lib/supabase/service";

const text = (s: string, status = 200) => new Response(s, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * CMI's server calls this after each card payment. The signature is checked;
 * an approved payment is recorded once (by CMI's transaction id) and only for the
 * link's own amount; only then is the money taken (POSTAUTH). Anything else
 * takes nothing.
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
    await log(false, { reason: "bad_signature", oid: String(body.oid ?? "").slice(0, 64) });
    return text(CMI_ANSWER.refuse);
  }
  if (r.kind === "declined") {
    await log(false, { reason: "declined", oid: r.oid, code: String(body.ProcReturnCode ?? "").slice(0, 8), message: String(body.ErrMsg ?? "").slice(0, 200) });
    return text(CMI_ANSWER.ack);
  }
  const { data, error } = await sb.rpc("record_cmi_payment", { p_oid: r.oid, p_amount: r.amountC, p_external_id: r.transId });
  if (error) {
    await log(false, { reason: error.message, oid: r.oid, amount_c: String(r.amountC), trans: r.transId });
    return text(CMI_ANSWER.refuse);
  }
  // a repeated call is already in the log under the same transaction id
  if (data === "recorded") await log(true, { oid: r.oid, amount_c: String(r.amountC) }, r.transId);
  return text(CMI_ANSWER.capture);
}
