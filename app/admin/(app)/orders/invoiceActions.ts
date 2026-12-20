"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import { invoiceFile } from "@/lib/invoices/file";
import { textToHtml } from "@/lib/requests/templates";
import { supabaseServer } from "@/lib/supabase/server";
import { logEmail } from "@/lib/server/privileged/serviceLog";

export type InvState = { seq: number; ok?: string; error?: string; number?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;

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
const why = (e: { message?: string }) => WHY[e.message ?? ""] ?? fr("Ça n'a pas marché. Réessayez dans un instant.");

const refresh = (number: string) => {
  revalidatePath(`/admin/orders/${number}`);
  revalidatePath("/admin/invoices");
};

/** the order as RLS lets this person see it */
async function order(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("orders").select("id, number").eq("id", id).maybeSingle();
  return data ? { sb, o: data } : null;
}

/** an invoice for the whole order, or for one received payment */
export async function issueInvoice(_: InvState, f: FormData): Promise<InvState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const x = await order(f.get("order"));
  if (!x) return { seq, error: fr("Cette commande n'existe plus.") };
  const pay = f.get("payment");
  if (pay && (typeof pay !== "string" || !UUID.test(pay))) return { seq, error: fr("Paiement inconnu.") };
  // digits only: people paste the ICE with spaces
  const ice = text(f, "ice", 40).replace(/[\s.\-]/g, "");
  if (ice && !/^[0-9]{15}$/.test(ice)) return { seq, error: WHY.bad_ice };
  const buyer = { name: text(f, "name", 200), address: text(f, "address", 400), ice };
  const { data, error } = await x.sb.rpc("issue_invoice", { p_order: x.o.id, p_payment: (pay || null) as string, p_buyer: buyer });
  if (error || !data) return { seq, error: why(error ?? {}) };
  refresh(x.o.number);
  const t = await adminT();
  return { seq, ok: t("Facture {number} émise.", { number: data }), number: data };
}

/** the manager cancels an invoice: a credit note takes it back, the invoice stays */
export async function cancelInvoice(_: InvState, f: FormData): Promise<InvState> {
  await requireCan("invoices.write");
  const seq = seqOf(f);
  const id = f.get("invoice");
  if (typeof id !== "string" || !UUID.test(id)) return { seq, error: fr("Facture inconnue.") };
  const reason = text(f, "reason", 500);
  if (!reason) return { seq, error: WHY.reason_needed };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("cancel_invoice", { p_invoice: id, p_reason: reason });
  if (error || !data) return { seq, error: why(error ?? {}) };
  const { data: inv } = await sb.from("invoices").select("orders(number)").eq("id", id).maybeSingle();
  if (inv?.orders) refresh(inv.orders.number);
  const t = await adminT();
  return { seq, ok: t("Avoir {number} émis.", { number: data }), number: data };
}

/** the PDF by e-mail to the client, from the admin */
export async function emailInvoice(_: InvState, f: FormData): Promise<InvState> {
  const me = await requireCan("payments.write");
  const seq = seqOf(f);
  const number = text(f, "number", 20);
  const subject = text(f, "subject", 200), body = text(f, "body", 8000);
  if (!subject || !body) return { seq, error: fr("Écrivez un objet et un message.") };
  const sb = await supabaseServer();
  const { data: inv } = await sb.from("invoices").select("id, order_id, orders(number, clients(email))").eq("number", number).maybeSingle();
  const to = inv?.orders?.clients?.email;
  if (!inv?.orders) return { seq, error: fr("Cette facture n'existe plus.") };
  if (!to) return { seq, error: fr("Ce client n'a pas d'e-mail.") };
  const sender = emailSender();
  if (!sender) return { seq, error: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
  try {
    const [{ email: replyTo }, pdf] = await Promise.all([getBusiness(), invoiceFile(sb, number)]);
    if (!pdf) return { seq, error: fr("Le PDF n'a pas pu être fait. Réessayez.") };
    const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo, attachments: [{ filename: pdf.name, content: pdf.data }] });
    await logEmail({ kind: "invoice", ok: true, external_id: id, detail: { invoice: number, by: me.id } });
  } catch (e) {
    await logEmail({ kind: "invoice", ok: false, detail: { invoice: number, message: String(e).slice(0, 500) } });
    return { seq, error: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
  }
  await sb.from("order_events").insert({ order_id: inv.order_id, kind: "email", body: subject, meta: { invoice: number } });
  refresh(inv.orders.number);
  const t = await adminT();
  return { seq, ok: t("{number} envoyée à {to}.", { number, to }) };

}
