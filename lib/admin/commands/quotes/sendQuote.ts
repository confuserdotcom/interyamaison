import { z } from "zod";
import { fr, type Vars } from "@/lib/admin/i18n/core";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { type Channel, CHANNEL } from "@/lib/quotes/labels";
import { quoteFile } from "@/lib/quotes/quoteFile";
import { textToHtml } from "@/lib/requests/templates";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { refusedBy } from "../said";
import { type Ctx, type Outcome, command } from "../types";
import { QUOTE_GONE, loadQuote, quoteRefused, refreshQuote } from "./shared";

const CHANNELS = Object.keys(CHANNEL) as [Channel, ...Channel[]];

/**
 * Marks a quote sent after the team sent it themselves: WhatsApp, their mail app, or by hand. From
 * then on it is the client's to answer and it no longer changes. Rung "tap" (D1).
 */
export const markQuoteSent = command<{ id: string; version: number; channel: Channel }, { number: string }>({
  name: "quotes.mark_sent",
  cap: "sales.write",
  rung: "tap",
  label: { fr: "Marquer un devis comme envoyé", en: "Mark a quote as sent" },
  input: z.object({ id: z.uuid(), version: z.number().int().nonnegative(), channel: z.enum(CHANNELS) }),
  async run(ctx, { id, version, channel }) {
    const q = await loadQuote(ctx, id);
    if (!q) return { ok: false, conflict: QUOTE_GONE };
    const { error } = await ctx.sb.rpc("send_quote", { p_id: q.id, p_version: version, p_channel: channel });
    if (error) return quoteRefused(ctx, error, q.id);
    refreshQuote(ctx, q);
    return { ok: true, value: { number: q.number } };
  },
});

type EmailInput = { id: string; version: number; subject: string; body: string };
type Composed = { q: NonNullable<Awaited<ReturnType<typeof loadQuote>>>; to: string; subject: string; body: string };

/** the e-mail as it would leave, with the address from the client's card, never from the input */
async function compose(ctx: Ctx, { id, subject, body }: EmailInput): Promise<Outcome<Composed>> {
  const q = await loadQuote(ctx, id);
  if (!q) return { ok: false, conflict: QUOTE_GONE };
  const { data: c } = await ctx.sb.from("clients").select("email").eq("id", q.client_id).maybeSingle();
  if (!c?.email) return { ok: false, invalid: fr("Ce client n'a pas d'e-mail.") };
  const s = subject.trim(), b = body.trim();
  if (!s || !b) return { ok: false, invalid: fr("Écrivez un objet et un message.") };
  if (q.status !== "draft" && q.status !== "sent") return refusedBy({ message: "not_draft" });
  return { ok: true, value: { q, to: c.email, subject: s, body: b } };
}

/**
 * The quote e-mailed from the site with its PDF, then marked sent. If it left but could not be
 * marked, the answer is still ok with `unmarked` saying why, so nobody sends it a second time.
 */
export const emailQuote = command<EmailInput, { to: string; number: string; unmarked?: { text: string; vars?: Vars } }>({
  name: "quotes.email",
  cap: "sales.write",
  rung: "tap",
  sends: true,
  label: { fr: "Envoyer un devis par e-mail avec son PDF", en: "E-mail a quote with its PDF" },
  input: z.object({ id: z.uuid(), version: z.number().int().nonnegative(), subject: z.string().max(200), body: z.string().max(8000) }),
  async preview(ctx, input) {
    const m = await compose(ctx, input);
    return m.ok ? { ok: true, value: { quote: m.value.q.number, to: m.value.to, subject: m.value.subject, body: m.value.body } } : m;
  },
  async run(ctx, input) {
    const m = await compose(ctx, input);
    if (!m.ok) return m;
    const { q, to, subject, body } = m.value;
    const sender = emailSender();
    if (!sender) return { ok: false, invalid: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
    try {
      const [{ email: replyTo }, pdf] = await Promise.all([getBusiness(), quoteFile(ctx.sb, { id: q.id })]);
      if (!pdf) return { ok: false, failed: fr("Le PDF du devis n'a pas pu être fait. Réessayez.") };
      const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo, attachments: [{ filename: pdf.name, content: pdf.data }] });
      await logEmail({ kind: "quote", ok: true, external_id: id, detail: { quote: q.number, by: ctx.staff?.id ?? "" } });
    } catch (e) {
      await logEmail({ kind: "quote", ok: false, detail: { quote: q.number, message: String(e).slice(0, 500) } });
      return { ok: false, failed: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
    }
    const { error } = await ctx.sb.rpc("send_quote", { p_id: q.id, p_version: input.version, p_channel: "email" });
    if (error) {
      const why = await quoteRefused(ctx, error, q.id);
      const text = "invalid" in why ? why.invalid : "conflict" in why ? why.conflict : why.failed;
      return { ok: true, value: { to, number: q.number, unmarked: { text, vars: "vars" in why ? why.vars : undefined } } };
    }
    refreshQuote(ctx, q);
    return { ok: true, value: { to, number: q.number } };
  },
});
