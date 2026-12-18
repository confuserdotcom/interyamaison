import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { SITE_URL } from "@/lib/site";
import { orderToTell } from "@/lib/server/privileged/clientMessages";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { noteOnOrder } from "@/lib/server/privileged/timeline";
import { whatsappSender } from "@/lib/integrations/whatsapp";
import { TEMPLATES } from "@/lib/whatsapp/messages";
import { sendWhatsApp } from "@/lib/whatsapp/send";
import { SUBJECT_EN, SUBJECT_FR, acceptedNotice, isMailed, stageMessage, trackUrl } from "./messages";

/**
 * Tells the client their order reached a stage: free on WhatsApp when their 24 h window is open,
 * else by e-mail when they gave one and e-mails are on. Logged in the order's timeline and in the
 * service log. Never throws: a stage change must not fail because of a message.
 */
export async function sendStageUpdate(orderNumber: string, stage: string): Promise<void> {
  const sender = emailSender();
  if (!isMailed(stage) || (!sender && !whatsappSender())) return;
  try {
    const o = await orderToTell(orderNumber);
    if (!o) return;
    const c = o.client;
    const b = await getBusiness();
    const msg = stageMessage({ lang: c.lang, client: c.name, atelier: b.name, number: o.number, stage, url: trackUrl(o.token) });
    if (c.phone) {
      const wa = await sendWhatsApp({
        phone: c.phone, lang: c.lang, text: msg.text, on: { order: o.id },
        template: TEMPLATES.order_update(c.name, o.number, (c.lang === "en" ? SUBJECT_EN : SUBJECT_FR)[stage] ?? stage),
      });
      if (wa.sent) return;
    }
    if (!sender || !c.email) return;
    const { id } = await sender.send({ to: c.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text), replyTo: b.email });
    await logEmail({ kind: "stage", ok: true, external_id: id, detail: { order: o.number, stage } });
    await noteOnOrder({ order_id: o.id, kind: "email", body: msg.text, meta: { auto: true, stage } });
  } catch (e) {
    await logEmail({ kind: "stage", ok: false, detail: { order: orderNumber, stage, message: String(e).slice(0, 500) } });
  }
}

/** the atelier hears at once when a client accepts on their link */
export async function sendAcceptedNotice(p: { quote: string; order: string; client: string }): Promise<void> {
  const sender = emailSender();
  if (!sender) return;
  try {
    const b = await getBusiness();
    const msg = acceptedNotice({ ...p, adminUrl: `${SITE_URL}/admin/orders/${p.order}` });
    const { id } = await sender.send({ to: b.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text) });
    await logEmail({ kind: "accepted", ok: true, external_id: id, detail: { order: p.order } });
  } catch (e) {
    await logEmail({ kind: "accepted", ok: false, detail: { order: p.order, message: String(e).slice(0, 500) } });
  }
}

/** to the atelier: a client left (or changed) a review on their link; it waits for the manager */
export async function sendReviewNotice(p: { order: string; stars: number; text: string }): Promise<void> {
  const sender = emailSender();
  if (!sender) return;
  try {
    const b = await getBusiness();
    const text = `${"★".repeat(p.stars)}${"☆".repeat(5 - p.stars)} sur la commande ${p.order}.\n\n${p.text ? `« ${p.text} »\n\n` : ""}Il attend votre accord avant d'aller sur le site :\n${SITE_URL}/admin/reviews`;
    const { id } = await sender.send({ to: b.email, subject: `Nouvel avis, ${p.stars}/5 : ${p.order}`, text, html: textToHtml(text) });
    await logEmail({ kind: "review", ok: true, external_id: id, detail: { order: p.order } });
  } catch (e) {
    await logEmail({ kind: "review", ok: false, detail: { order: p.order, message: String(e).slice(0, 500) } });
  }
}
