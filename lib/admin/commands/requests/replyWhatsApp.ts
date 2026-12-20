import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { command } from "../types";
import { loadRequest } from "./shared";

type Input = { id: string; text: string };

/**
 * A reply typed by the team, sent through the WhatsApp API. It only goes while the client's free
 * 24 h window is open; past it, `invalid` says to use the one-tap button or e-mail instead.
 */
export const replyWhatsApp = command<Input, { number: string }>({
  name: "requests.reply_whatsapp",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Répondre au client sur WhatsApp", en: "Reply to the client on WhatsApp" },
  input: z.object({ id: z.uuid(), text: z.string().max(4000) }),
  async preview(ctx, { id, text }) {
    const t = text.trim();
    if (!t) return { ok: false, invalid: fr("Le message est vide ou trop long.") };
    const r = await loadRequest(ctx, id);
    if (!r?.clients?.phone) return { ok: false, invalid: fr("Ce client n'a pas de numéro.") };
    return { ok: true, value: { to: r.clients.phone, text: t } };
  },
  async run(ctx, { id, text }) {
    const t = text.trim();
    if (!t) return { ok: false, invalid: fr("Le message est vide ou trop long.") };
    const r = await loadRequest(ctx, id);
    const phone = r?.clients?.phone;
    if (!r || !phone) return { ok: false, invalid: fr("Ce client n'a pas de numéro.") };
    const res = await sendWhatsApp({ phone, text: t, lang: r.lang, template: null, on: { request: r.id }, by: ctx.staff?.id });
    if (!res.sent) return { ok: false, invalid: fr("Les 24 h sont passées : WhatsApp ne peut plus partir gratuitement. Utilisez le bouton WhatsApp ou l'e-mail.") };
    ctx.refresh.path(`/admin/requests/${r.number}`);
    return { ok: true, value: { number: r.number } };
  },
});
