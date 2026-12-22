"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { cancelInvoice as cancelCmd, emailInvoice as emailCmd, issueInvoice as issueCmd } from "@/lib/admin/commands/orders/invoices";
import { screenMessage } from "@/lib/admin/commands/screen";
import { requireCan } from "@/lib/auth/session";

/* The order page's invoices, on the invoices.* commands (CON-330). */

export type InvState = { seq: number; ok?: string; error?: string; number?: string };

const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;

/** an invoice for the whole order, or for one received payment */
export async function issueInvoice(_: InvState, f: FormData): Promise<InvState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const pay = f.get("payment");
  const o = await execute(issueCmd, {
    order: f.get("order"), payment: pay || undefined, name: text(f, "name", 200), address: text(f, "address", 400), ice: text(f, "ice", 40),
  }, await commandCtx());
  if (!o.ok) {
    if ("malformed" in o) return { seq, error: o.malformed.some((m) => m.startsWith("payment")) ? fr("Paiement inconnu.") : fr("Cette commande n'existe plus.") };
    return { seq, error: screenMessage(o) };
  }
  const t = await adminT();
  return { seq, ok: t("Facture {number} émise.", { number: o.value.number }), number: o.value.number };
}

/** the manager cancels an invoice: a credit note takes it back, the invoice stays */
export async function cancelInvoice(_: InvState, f: FormData): Promise<InvState> {
  await requireCan("invoices.write");
  const seq = seqOf(f);
  const o = await execute(cancelCmd, { invoice: f.get("invoice"), reason: text(f, "reason", 500) }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, fr("Facture inconnue.")) };
  const t = await adminT();
  return { seq, ok: t("Avoir {number} émis.", { number: o.value.number }), number: o.value.number };
}

/** the PDF by e-mail to the client, from the admin */
export async function emailInvoice(_: InvState, f: FormData): Promise<InvState> {
  await requireCan("payments.write");
  const seq = seqOf(f);
  const o = await execute(emailCmd, { number: text(f, "number", 20), subject: text(f, "subject", 200), body: text(f, "body", 8000) }, await commandCtx());
  if (!o.ok) return { seq, error: screenMessage(o, fr("Cette facture n'existe plus.")) };
  const t = await adminT();
  return { seq, ok: t("{number} envoyée à {to}.", { number: o.value.number, to: o.value.to }) };
}
