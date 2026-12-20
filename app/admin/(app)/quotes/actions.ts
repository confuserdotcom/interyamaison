"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { redirect } from "next/navigation";
import type { DraftReply } from "@/components/admin/ui/useDraftSave";
import { commandCtx } from "@/lib/admin/commands/ctx";
import { execute } from "@/lib/admin/commands/execute";
import { createQuote } from "@/lib/admin/commands/quotes/createQuote";
import { acceptQuote as acceptCmd, declineQuote as declineCmd, reviseQuote as reviseCmd } from "@/lib/admin/commands/quotes/decideQuote";
import { saveQuoteDraft } from "@/lib/admin/commands/quotes/saveQuoteDraft";
import { emailQuote as emailCmd, markQuoteSent } from "@/lib/admin/commands/quotes/sendQuote";
import type { Outcome } from "@/lib/admin/commands/types";
import { requireCan } from "@/lib/auth/session";
import type { Channel } from "@/lib/quotes/labels";
import type { LineInput, QuoteSums } from "@/lib/quotes/lines";
import { supabaseServer } from "@/lib/supabase/server";

/*
 * The quote pages' actions: each reads its form and runs a command from lib/admin/commands/quotes
 * (CON-330), the same code the assistant runs. Messages are said in the person's language.
 */

export type ActState = { seq: number; ok?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const int = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);
const GONE = fr("Ce devis n'existe plus.");

/** an outcome that is not ok, in the person's language; `stale` names an old page */
async function say(o: Exclude<Outcome<unknown>, { ok: true }>, stale = GONE): Promise<string> {
  const t = await adminT();
  if ("refused" in o) return t(o.refused === "login" ? "Session expirée. Reconnectez-vous." : "Vous n’avez pas accès à cette action.");
  if ("malformed" in o) return t(stale);
  if ("invalid" in o) return t(o.invalid, o.vars);
  if ("conflict" in o) return t(o.conflict, o.vars);
  if ("failed" in o) return t(o.failed);
  return t("Confirmation nécessaire.");
}

/** a new draft from a request (its design becomes the first line) or from a client's card */
export async function newQuote(f: FormData): Promise<void> {
  await requireCan("sales.write");
  const request = String(f.get("request") ?? ""), client = String(f.get("client") ?? "");
  if (!UUID.test(request) && !UUID.test(client)) redirect("/admin/clients");
  const o = await execute(createQuote, { requestId: UUID.test(request) ? request : undefined, clientId: UUID.test(client) ? client : undefined }, await commandCtx());
  if (o.ok) redirect(`/admin/quotes/${o.value.number}`);
  if (!UUID.test(request)) redirect(`/admin/clients/${client}?erreur=devis`);
  // back to the request the button was on, when it still exists
  const { data: r } = await (await supabaseServer()).from("requests").select("number").eq("id", request).maybeSingle();
  redirect(r ? `/admin/requests/${r.number}?erreur=devis` : "/admin/requests");
}

export type QuoteDraft = { lines: string; valid_until: string; lead_time: string; deposit_pct: number; note: string };

/**
 * The draft as it stands, saved by itself while it is written (spec D8). `version` is the one the
 * editor started from: when somebody else saved since, nothing is written and the answer says who.
 */
export async function saveDraft(id: string, version: number, draft: QuoteDraft): Promise<DraftReply<QuoteSums>> {
  await requireCan("sales.write");
  const t = await adminT();
  let lines: LineInput[];
  try {
    lines = JSON.parse(String(draft?.lines ?? ""));
  } catch {
    return { error: t("Les lignes n'ont pas pu être lues. Rechargez la page.") };
  }
  const o = await execute(saveQuoteDraft, {
    id, version, lines, validUntil: draft?.valid_until, leadTime: draft?.lead_time, depositPct: draft?.deposit_pct, note: draft?.note,
  }, await commandCtx());
  if (o.ok) return { ok: o.value.sums, version: o.value.version };
  if ("malformed" in o) {
    const field = o.malformed[0]?.split(/[.:]/)[0];
    return { error: field === "validUntil" ? t("La date de validité n'est pas une date.") : field === "depositPct" ? t("L'acompte est un pourcentage de 0 à 100.") : field === "lines" ? t("Les lignes n'ont pas pu être lues. Rechargez la page.") : t("Le changement n'a pas été enregistré. Réessayez.") };
  }
  if ("conflict" in o) return { conflict: t(o.conflict, o.vars) };
  if ("invalid" in o) {
    const at = Object.keys(o.fields ?? {})[0]?.match(/^lines\.(\d+)$/);
    return { error: t(o.invalid, o.vars), ...(at ? { line: Number(at[1]) } : {}) };
  }
  return { error: await say(o) };
}

/** WhatsApp, the mail app or by hand: the tap that sends it marks it sent */
export async function markSent(id: string, version: number, channel: Channel): Promise<{ error?: string }> {
  await requireCan("sales.write");
  const o = await execute(markQuoteSent, { id, version, channel }, await commandCtx());
  if (o.ok) return {};
  if ("malformed" in o && o.malformed.some((m) => m.startsWith("channel"))) return { error: (await adminT())(fr("Moyen d'envoi inconnu.")) };
  return { error: await say(o) };
}

/** sent from the admin through Resend, then marked sent */
export async function emailQuote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const o = await execute(emailCmd, { id: f.get("id"), version, subject: text(f, "subject", 200), body: text(f, "body", 8000) }, await commandCtx());
  if (!o.ok) return { seq, error: await say(o) };
  const t = await adminT();
  if (o.value.unmarked) return { seq, error: t("L'e-mail est parti, mais le devis n'a pas été marqué envoyé : {why}", { why: t(o.value.unmarked.text, o.value.unmarked.vars) }) };
  return { seq, ok: t("Devis envoyé à {to}.", { to: o.value.to }) };
}

export async function reviseQuote(f: FormData): Promise<void> {
  await requireCan("sales.write");
  const id = f.get("id");
  const o = await execute(reviseCmd, { id }, await commandCtx());
  if (o.ok) redirect(`/admin/quotes/${o.value.number}`);
  if ("malformed" in o || ("conflict" in o && o.conflict === GONE)) redirect("/admin/quotes");
  const { data: q } = await (await supabaseServer()).from("quotes").select("number").eq("id", String(id)).maybeSingle();
  redirect(q ? `/admin/quotes/${q.number}?erreur=version` : "/admin/quotes");
}

export async function acceptQuote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const o = await execute(acceptCmd, { id: f.get("id"), version }, await commandCtx());
  if (!o.ok) return { seq, error: await say(o) };
  redirect(`/admin/orders/${o.value.order}`);
}

export async function declineQuote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const o = await execute(declineCmd, { id: f.get("id"), reason: text(f, "reason", 500) }, await commandCtx());
  return o.ok ? { seq, ok: fr("Devis classé refusé.") } : { seq, error: await say(o) };
}
