"use server";
import { z } from "zod";
import { cmiConfig, cmiForm } from "@/lib/payments/cmi";
import { SITE_URL } from "@/lib/site";
import { supabasePublic } from "@/lib/supabase/public";

/** what the Pay button gets back: the signed form to post to CMI, or why there is none */
export type LinkPayState =
  | { ok: true; action: string; fields: Record<string, string> }
  | { ok: false; error: "gone" | "off" }
  | null;

const input = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) });

/**
 * Builds the signed CMI form when the client presses Pay, not when the page is drawn: CMI's form
 * carries the client's e-mail and phone, and the payment-link page must not (CON-229, as CON-213
 * did for the shop's order page). The link is read again here, so a link paid, cancelled or
 * expired since the page was drawn asks for nothing.
 */
export async function startLinkPay(_prev: LinkPayState, form: FormData): Promise<LinkPayState> {
  const p = input.safeParse({ token: form.get("token") });
  if (!p.success) return { ok: false, error: "gone" };
  const { token } = p.data;
  const cfg = cmiConfig();
  const sb = supabasePublic();
  if (!cfg || !sb) return { ok: false, error: "off" };
  const { data } = await sb.rpc("payment_link_view", { p_token: token });
  const l = data?.[0];
  if (!l || l.status !== "open") return { ok: false, error: "gone" };
  const back = (r: string) => `${SITE_URL}/api/cmi/retour?t=${token}&r=${r}`;
  const { action, fields } = cmiForm(cfg, {
    oid: l.oid, amountC: l.amount_c, lang: l.lang === "en" ? "en" : "fr",
    client: { name: l.client_name, email: l.client_email, phone: l.client_phone },
    urls: { ok: back("ok"), fail: back("echec"), callback: `${SITE_URL}/api/cmi/callback`, shop: SITE_URL },
  });
  return { ok: true, action, fields };
}
