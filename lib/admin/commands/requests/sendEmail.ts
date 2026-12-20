import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { type Ctx, type Outcome, command } from "../types";
import { GONE, loadRequest, refreshRequest } from "./shared";

type Input = { id: string; subject: string; body: string };
type Mail = { number: string; requestId: string; to: string; subject: string; body: string };

/** the message as it would leave: the address comes from the client's card, never from the input */
async function compose(ctx: Ctx, { id, subject, body }: Input): Promise<Outcome<Mail>> {
  const s = subject.trim(), b = body.trim();
  if (!s || !b) return { ok: false, invalid: fr("Écrivez un objet et un message.") };
  const r = await loadRequest(ctx, id);
  if (!r) return { ok: false, conflict: GONE };
  const to = r.clients?.email;
  if (!to) return { ok: false, invalid: fr("Ce client n'a pas d'e-mail.") };
  return { ok: true, value: { number: r.number, requestId: r.id, to, subject: s, body: b } };
}

/** an e-mail to the client of a request, from the site's address; the answer lands in the atelier's inbox */
export const sendEmail = command<Input, { to: string; number: string; unlogged: boolean }>({
  name: "requests.send_email",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Envoyer un e-mail au client d'une demande", en: "Send an e-mail to a request's client" },
  input: z.object({ id: z.uuid(), subject: z.string().max(200), body: z.string().max(8000) }),
  async preview(ctx, input) {
    const m = await compose(ctx, input);
    return m.ok ? { ok: true, value: { to: m.value.to, subject: m.value.subject, body: m.value.body } } : m;
  },
  async run(ctx, input) {
    const m = await compose(ctx, input);
    if (!m.ok) return m;
    const { to, subject, body, number, requestId } = m.value;
    const sender = emailSender();
    if (!sender) return { ok: false, invalid: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
    try {
      const { email: replyTo } = await getBusiness();
      const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo });
      await logEmail({ kind: "reply", ok: true, external_id: id, detail: { request: number, by: ctx.staff?.id ?? "" } });
    } catch (e) {
      await logEmail({ kind: "reply", ok: false, detail: { request: number, message: String(e).slice(0, 500) } });
      return { ok: false, failed: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
    }
    const { error } = await ctx.sb.from("request_events").insert({ request_id: requestId, kind: "email", body: `${subject}\n\n${body}`.slice(0, 4000) });
    // the e-mail is gone either way: an error here would invite a second send, so it is ok and says so
    if (error) return { ok: true, value: { to, number, unlogged: true } };
    refreshRequest(ctx, number);
    return { ok: true, value: { to, number, unlogged: false } };
  },
});
