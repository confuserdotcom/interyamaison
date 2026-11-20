import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { SITE_URL } from "@/lib/site";
import { supabaseService } from "@/lib/supabase/service";
import { acceptedNotice, isMailed, stageMessage, trackUrl } from "./messages";

/**
 * Tells the client their order reached a stage, by e-mail, when they gave one
 * and e-mails are switched on. Logged in the order's timeline and in the
 * service log. Never throws: a stage change must not fail because of mail.
 */
export async function sendStageEmail(orderNumber: string, stage: string): Promise<void> {
  const sender = emailSender();
  if (!sender || !isMailed(stage)) return;
  const svc = supabaseService();
  const log = (row: { ok: boolean; external_id?: string; detail?: Record<string, string> }) =>
    svc.from("integration_events").insert({ service: "email", direction: "out", kind: "stage", ...row });
  try {
    const { data: o } = await svc.from("orders").select("id, number, quote_id, clients(name, email, lang)").eq("number", orderNumber).maybeSingle();
    const c = o?.clients;
    if (!o?.quote_id || !c?.email) return;
    const { data: l } = await svc.rpc("link_of_quote", { p_quote: o.quote_id });
    const token = (l as { token?: string } | null)?.token;
    if (!token) return;
    const b = await getBusiness();
    const msg = stageMessage({ lang: c.lang, client: c.name, atelier: b.name, number: o.number, stage, url: trackUrl(token) });
    const { id } = await sender.send({ to: c.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text), replyTo: b.email });
    await log({ ok: true, external_id: id, detail: { order: o.number, stage } });
    await svc.from("order_events").insert({ order_id: o.id, kind: "email", body: msg.text, meta: { auto: true, stage } });
  } catch (e) {
    await log({ ok: false, detail: { order: orderNumber, stage, message: String(e).slice(0, 500) } });
  }
}

/** the atelier hears at once when a client accepts on their link */
export async function sendAcceptedNotice(p: { quote: string; order: string; client: string }): Promise<void> {
  const sender = emailSender();
  if (!sender) return;
  const svc = supabaseService();
  try {
    const b = await getBusiness();
    const msg = acceptedNotice({ ...p, adminUrl: `${SITE_URL}/admin/orders/${p.order}` });
    const { id } = await sender.send({ to: b.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text) });
    await svc.from("integration_events").insert({ service: "email", direction: "out", kind: "accepted", ok: true, external_id: id, detail: { order: p.order } });
  } catch (e) {
    await svc.from("integration_events").insert({ service: "email", direction: "out", kind: "accepted", ok: false, detail: { order: p.order, message: String(e).slice(0, 500) } });
  }
}

/** to the atelier: a client left (or changed) a review on their link; it waits for the manager */
export async function sendReviewNotice(p: { order: string; stars: number; text: string }): Promise<void> {
  const sender = emailSender();
  if (!sender) return;
  const svc = supabaseService();
  try {
    const b = await getBusiness();
    const text = `${"★".repeat(p.stars)}${"☆".repeat(5 - p.stars)} sur la commande ${p.order}.\n\n${p.text ? `« ${p.text} »\n\n` : ""}Il attend votre accord avant d'aller sur le site :\n${SITE_URL}/admin/reviews`;
    const { id } = await sender.send({ to: b.email, subject: `Nouvel avis, ${p.stars}/5 : ${p.order}`, text, html: textToHtml(text) });
    await svc.from("integration_events").insert({ service: "email", direction: "out", kind: "review", ok: true, external_id: id, detail: { order: p.order } });
  } catch (e) {
    await svc.from("integration_events").insert({ service: "email", direction: "out", kind: "review", ok: false, detail: { order: p.order, message: String(e).slice(0, 500) } });
  }
}
