import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { supabaseService } from "@/lib/supabase/service";
import { visitMessage } from "./messages";
import type { Kind } from "./plan";

/** where the showroom is, in one line: "Bd Mohammed V, Oujda" */
export const showroomLine = (b: { street?: string | null; city?: string | null }) => [b.street, b.city].filter(Boolean).join(", ") || null;

/**
 * Confirms a booked (or moved) visit to the client by e-mail, when they gave one
 * and e-mails are on. Logged in the request's timeline and the service log.
 * Never throws: a booking must not fail because of mail.
 */
export async function sendVisitEmail(appointmentId: string, moved: boolean): Promise<void> {
  const sender = emailSender();
  if (!sender) return;
  const svc = supabaseService();
  const log = (row: { ok: boolean; external_id?: string; detail?: Record<string, string> }) =>
    svc.from("integration_events").insert({ service: "email", direction: "out", kind: "visit", ...row });
  try {
    const { data: a } = await svc.from("appointments").select("id, kind, status, starts_at, address, request_id, clients(name, email, lang)").eq("id", appointmentId).maybeSingle();
    const c = a?.clients;
    if (!a || a.status !== "planned" || !c?.email) return;
    const b = await getBusiness();
    const msg = visitMessage({
      lang: c.lang, client: c.name, atelier: b.name, kind: a.kind as Kind, at: a.starts_at, moved,
      address: a.address, showroom: showroomLine(b), phone: b.phones[0] ?? null,
    });
    const { id } = await sender.send({ to: c.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text), replyTo: b.email });
    await log({ ok: true, external_id: id, detail: { appointment: a.id } });
    if (a.request_id) await svc.from("request_events").insert({ request_id: a.request_id, kind: "email", body: msg.text, meta: { auto: true, visit: a.id } });
  } catch (e) {
    await log({ ok: false, detail: { appointment: appointmentId, message: String(e).slice(0, 500) } });
  }
}
