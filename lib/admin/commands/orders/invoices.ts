import { z } from "zod";
import { fr } from "@/lib/admin/i18n/core";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { INVOICE_NUMBER, invoiceFile } from "@/lib/invoices/file";
import { textToHtml } from "@/lib/requests/templates";
import { logEmail } from "@/lib/server/privileged/serviceLog";
import { type Ctx, type Outcome, command } from "../types";

/* Invoices: legal documents with numbers that are never skipped. Every one is rung "tap" (D1). */

const WHY: Record<string, string> = {
  legal_missing: fr("Les mentions légales manquent : remplissez Réglages, Facturation."),
  // CON-310 step 5: an invoice number is legal and never skipped; a practice order gets none
  demo_order: fr("Commande de démo : elle ne se facture pas, pour ne pas prendre un vrai numéro de facture."),
  not_found: fr("Ce paiement ou cette commande n'existe plus. Rechargez la page."),
  bad_buyer: fr("Le nom ou l'adresse du client est trop long."),
  bad_ice: fr("L'ICE du client compte 15 chiffres."),
  ice_needed: fr("Client professionnel : son ICE est obligatoire sur la facture."),
  already_invoiced: fr("Déjà facturé. Rechargez la page pour voir la facture."),
  order_cancelled: fr("Commande annulée : pas de facture pour la commande entière."),
  has_payment_invoices: fr("Des paiements de cette commande sont déjà facturés un par un : continuez paiement par paiement."),
  not_received: fr("Cet argent est encore chez le coursier : facturez-le quand il est remis."),
  no_lines: fr("La commande n'a aucune ligne à facturer."),
  manager_only: fr("Seul le gérant peut annuler une facture."),
  reason_needed: fr("Écrivez pourquoi la facture est annulée."),
  already_cancelled: fr("Cette facture a déjà son avoir."),
};

/** a known refusal is something the person can fix; anything else is safe to try again */
function invoiceRefused(e: { message?: string } | null) {
  const known = e?.message ? WHY[e.message] : undefined;
  return known ? { ok: false as const, invalid: known } : { ok: false as const, failed: fr("Ça n'a pas marché. Réessayez dans un instant.") };
}

function refreshInvoice(ctx: Ctx, number: string) {
  ctx.refresh.path(`/admin/orders/${number}`);
  ctx.refresh.path("/admin/invoices");
}

/**
 * An invoice for the whole order, or for one received payment, with the buyer's name, address and
 * ICE (15 digits, people paste it with spaces). The number is taken for good.
 */
export const issueInvoice = command<{ order: string; payment?: string; name: string; address: string; ice: string }, { number: string }>({
  name: "invoices.issue",
  cap: "payments.write",
  rung: "tap",
  label: { fr: "Émettre une facture", en: "Issue an invoice" },
  input: z.object({ order: z.uuid(), payment: z.uuid().optional(), name: z.string().max(200), address: z.string().max(400), ice: z.string().max(40) }),
  async run(ctx, { order, payment, name, address, ice: typed }) {
    const ice = typed.replace(/[\s.\-]/g, "");
    if (ice && !/^[0-9]{15}$/.test(ice)) return { ok: false, invalid: WHY.bad_ice, fields: { ice: WHY.bad_ice } };
    const { data: o } = await ctx.sb.from("orders").select("id, number").eq("id", order).maybeSingle();
    if (!o) return { ok: false, conflict: fr("Cette commande n'existe plus.") };
    const { data, error } = await ctx.sb.rpc("issue_invoice", { p_order: o.id, p_payment: (payment ?? null) as string, p_buyer: { name: name.trim(), address: address.trim(), ice } });
    if (error || !data) return invoiceRefused(error);
    refreshInvoice(ctx, o.number);
    return { ok: true, value: { number: data } };
  },
});

/** the manager cancels an invoice: a credit note takes it back, the invoice stays */
export const cancelInvoice = command<{ invoice: string; reason: string }, { number: string }>({
  name: "invoices.cancel",
  cap: "invoices.write",
  rung: "tap",
  label: { fr: "Annuler une facture par un avoir", en: "Cancel an invoice with a credit note" },
  input: z.object({ invoice: z.uuid(), reason: z.string().max(500) }),
  async run(ctx, { invoice, reason }) {
    if (!reason.trim()) return { ok: false, invalid: WHY.reason_needed, fields: { reason: WHY.reason_needed } };
    const { data, error } = await ctx.sb.rpc("cancel_invoice", { p_invoice: invoice, p_reason: reason.trim() });
    if (error || !data) return invoiceRefused(error);
    const { data: inv } = await ctx.sb.from("invoices").select("orders(number)").eq("id", invoice).maybeSingle();
    if (inv?.orders) refreshInvoice(ctx, inv.orders.number);
    return { ok: true, value: { number: data } };
  },
});

type MailInput = { number: string; subject: string; body: string };
type Mail = { to: string; orderId: string; order: string; subject: string; body: string };

/** the e-mail as it would leave: the address is the client's, from the order, never from the input */
async function compose(ctx: Ctx, { number, subject, body }: MailInput): Promise<Outcome<Mail>> {
  const s = subject.trim(), b = body.trim();
  if (!s || !b) return { ok: false, invalid: fr("Écrivez un objet et un message.") };
  const { data: inv } = await ctx.sb.from("invoices").select("id, order_id, orders(number, clients(email))").eq("number", number).maybeSingle();
  if (!inv?.orders) return { ok: false, conflict: fr("Cette facture n'existe plus.") };
  const to = inv.orders.clients?.email;
  if (!to) return { ok: false, invalid: fr("Ce client n'a pas d'e-mail.") };
  return { ok: true, value: { to, orderId: inv.order_id, order: inv.orders.number, subject: s, body: b } };
}

/** the invoice's PDF by e-mail to the client, written in the order's history */
export const emailInvoice = command<MailInput, { number: string; to: string }>({
  name: "invoices.email",
  cap: "payments.write",
  rung: "tap",
  sends: true,
  label: { fr: "Envoyer une facture par e-mail", en: "E-mail an invoice" },
  input: z.object({ number: z.string().regex(INVOICE_NUMBER), subject: z.string().max(200), body: z.string().max(8000) }),
  async preview(ctx, input) {
    const m = await compose(ctx, input);
    return m.ok ? { ok: true, value: { invoice: input.number, to: m.value.to, subject: m.value.subject, body: m.value.body } } : m;
  },
  async run(ctx, input) {
    const m = await compose(ctx, input);
    if (!m.ok) return m;
    const { to, orderId, order, subject, body } = m.value;
    const sender = emailSender();
    if (!sender) return { ok: false, invalid: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
    try {
      const [{ email: replyTo }, pdf] = await Promise.all([getBusiness(), invoiceFile(ctx.sb, input.number)]);
      if (!pdf) return { ok: false, failed: fr("Le PDF n'a pas pu être fait. Réessayez.") };
      const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo, attachments: [{ filename: pdf.name, content: pdf.data }] });
      await logEmail({ kind: "invoice", ok: true, external_id: id, detail: { invoice: input.number, by: ctx.staff?.id ?? "" } });
    } catch (e) {
      await logEmail({ kind: "invoice", ok: false, detail: { invoice: input.number, message: String(e).slice(0, 500) } });
      return { ok: false, failed: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
    }
    // sent: a failed history line must not turn into a second send, so it is not checked here (as before)
    await ctx.sb.from("order_events").insert({ order_id: orderId, kind: "email", body: subject, meta: { invoice: input.number } });
    refreshInvoice(ctx, order);
    return { ok: true, value: { number: input.number, to } };
  },
});
