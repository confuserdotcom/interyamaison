import "server-only";
import type { WaInbound } from "@/lib/integrations/whatsapp";
import { supabaseService } from "@/lib/supabase/service";
import type { StoreResult } from "@/lib/whatsapp/inbound";

/*
 * WhatsApp messages in and out.
 *
 * The gate: storeInbound() and linkOfRequest() serve Meta's webhook, which has checked the
 * message's signature first. whatsappWindow() and noteWhatsAppSent() serve sendWhatsApp(), the one
 * place messages leave from.
 */

/** files the message under its client and request; says `duplicate` when Meta sent it twice */
export async function storeInbound(m: WaInbound): Promise<StoreResult> {
  const { data, error } = await supabaseService().rpc("whatsapp_inbound", { p_msg: m });
  if (error) throw new Error(error.message);
  return data as unknown as StoreResult;
}

/** the token of the request's private link, while it works */
export async function linkOfRequest(requestId: string): Promise<string | null> {
  const { data } = await supabaseService().from("client_links").select("token, expires_at").eq("request_id", requestId).maybeSingle();
  return data && (!data.expires_at || data.expires_at > new Date().toISOString()) ? data.token : null;
}

/** until when this phone may be written to for free (24 h after its last message), or null */
export async function whatsappWindow(phone: string, now: Date): Promise<string | null> {
  const { data } = await supabaseService().rpc("whatsapp_window", { p_phone: phone, p_now: now.toISOString() });
  return (data as string | null) ?? null;
}

export async function noteWhatsAppSent(phone: string, at: Date): Promise<void> {
  await supabaseService().from("whatsapp_contacts").update({ last_out_at: at.toISOString() }).eq("phone", phone);
}
