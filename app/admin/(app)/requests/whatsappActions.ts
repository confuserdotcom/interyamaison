"use server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { replyWhatsApp } from "@/lib/admin/commands/requests/replyWhatsApp";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan, type FormState } from "@/lib/auth/session";

/** staff types a reply; it goes through the API only while the client's free window is open (requests.reply_whatsapp) */
export async function replyOnWhatsApp(_: FormState, f: FormData): Promise<FormState> {
  await requireCan("sales.write");
  const o = await execute(replyWhatsApp, { id: String(f.get("request") ?? ""), text: String(f.get("text") ?? "") }, await commandCtx());
  if (o.ok) return { ok: fr("Envoyé sur WhatsApp.") };
  if ("malformed" in o) return { error: o.malformed.some((m) => m.startsWith("text")) ? fr("Le message est vide ou trop long.") : fr("Demande inconnue.") };
  return { error: screenMessage(o) };
}
