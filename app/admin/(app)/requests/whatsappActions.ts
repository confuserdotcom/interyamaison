"use server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { requireCan, type FormState } from "@/lib/auth/session";
import { supabaseServer } from "@/lib/supabase/server";
import { sendWhatsApp } from "@/lib/whatsapp/send";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** staff types a reply; it goes through the API only while the client's free window is open */
export async function replyOnWhatsApp(_: FormState, f: FormData): Promise<FormState> {
  const me = await requireCan("sales.write");
  const id = String(f.get("request") ?? ""), text = String(f.get("text") ?? "").trim();
  if (!UUID.test(id)) return { error: fr("Demande inconnue.") };
  if (!text || text.length > 4000) return { error: fr("Le message est vide ou trop long.") };
  const sb = await supabaseServer();
  const { data: r } = await sb.from("requests").select("id, number, lang, clients(phone)").eq("id", id).maybeSingle();
  const phone = r?.clients?.phone;
  if (!r || !phone) return { error: fr("Ce client n'a pas de numéro.") };
  const res = await sendWhatsApp({ phone, text, lang: r.lang, template: null, on: { request: r.id }, by: me.id });
  if (!res.sent) return { error: fr("Les 24 h sont passées : WhatsApp ne peut plus partir gratuitement. Utilisez le bouton WhatsApp ou l'e-mail.") };
  revalidatePath(`/admin/requests/${r.number}`);
  return { ok: fr("Envoyé sur WhatsApp.") };
}
