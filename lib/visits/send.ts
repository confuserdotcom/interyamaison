import "server-only";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { visitToConfirm } from "@/lib/server/privileged/clientMessages";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { noteOnRequest } from "@/lib/server/privileged/timeline";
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
  try {
    const a = await visitToConfirm(appointmentId);
    const c = a?.clients;
    if (!a || !c?.email) return;
    const b = await getBusiness();
    const msg = visitMessage({
      lang: c.lang, client: c.name, atelier: b.name, kind: a.kind as Kind, at: a.starts_at, moved,
      address: a.address, showroom: showroomLine(b), phone: b.phones[0] ?? null,
    });
    const { id } = await sender.send({ to: c.email, subject: msg.subject, text: msg.text, html: textToHtml(msg.text), replyTo: b.email });
    await logEmail({ kind: "visit", ok: true, external_id: id, detail: { appointment: a.id } });
    if (a.request_id) await noteOnRequest({ request_id: a.request_id, kind: "email", body: msg.text, meta: { auto: true, visit: a.id } });
  } catch (e) {
    await logEmail({ kind: "visit", ok: false, detail: { appointment: appointmentId, message: String(e).slice(0, 500) } });
  }
}
