"use server";
import { adminT } from "@/lib/admin/lang-server";
import { fr } from "@/lib/admin/i18n/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { DraftReply } from "@/components/admin/ui/useDraftSave";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireCan } from "@/lib/auth/session";
import { getBusiness } from "@/lib/businessFacts";
import { emailSender } from "@/lib/integrations/email";
import type { MirrorSpec } from "@/lib/mirror";
import { formatMAD } from "@/lib/money";
import { designRows } from "@/lib/requests/design";
import { textToHtml } from "@/lib/requests/templates";
import { type Channel, CHANNEL, refusal } from "@/lib/quotes/labels";
import { quoteLines } from "@/lib/quotes/fromDesign";
import { sentDesign } from "@/lib/requests/sentDesign";
import { type QuoteSums, designLine, parseLines, quoteSums } from "@/lib/quotes/lines";
import { supabaseServer } from "@/lib/supabase/server";
import { type Measure, measureLines } from "@/lib/visits/plan";
import { supabaseService } from "@/lib/supabase/service";
import { sendStageUpdate } from "@/lib/track/send";
import { quoteFile } from "./pdf";
import { reserveByNumber } from "@/lib/stock/reserve";

export type ActState = { seq: number; ok?: string; error?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max);
const seqOf = (f: FormData) => Number(f.get("seq") ?? 0) + 1;
const int = (v: unknown) => (typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null);

/** the quote as RLS lets this person see it; ids from forms are never trusted alone */
async function load(id: unknown) {
  if (typeof id !== "string" || !UUID.test(id)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("quotes").select("id, number, status, version, updated_by, request_id, client_id, requests(number)").eq("id", id).maybeSingle();
  return data ? { sb, q: data } : null;
}

const refresh = (q: { number: string; requests?: { number: string } | null; client_id: string }) => {
  revalidatePath(`/admin/quotes/${q.number}`);
  revalidatePath("/admin/quotes");
  if (q.requests?.number) revalidatePath(`/admin/requests/${q.requests.number}`);
  revalidatePath(`/admin/clients/${q.client_id}`);
  revalidatePath("/admin/requests");
  revalidatePath("/admin");
};

/** "stale" names who saved in between, when we can tell */
async function why(sb: Awaited<ReturnType<typeof supabaseServer>>, e: { message?: string; code?: string; details?: string }, quoteId: string) {
  if (e.message === "stale") {
    const { data: q } = await sb.from("quotes").select("updated_by").eq("id", quoteId).maybeSingle();
    const { data: p } = q?.updated_by ? await sb.from("profiles").select("full_name").eq("id", q.updated_by).maybeSingle() : { data: null };
    const who = p?.full_name;
    const t = await adminT();
    if (who) return t("{who} vient de modifier ce devis. Rechargez la page, puis refaites votre changement.", { who });
  }
  return refusal(e, formatMAD, e.details, await adminT());
}

/** a new draft from a request (its design becomes the first line) or from a client's card */
export async function newQuote(f: FormData): Promise<void> {
  await requireCan("sales.write");
  const sb = await supabaseServer();
  const request = String(f.get("request") ?? ""), client = String(f.get("client") ?? "");
  let lines: unknown[] = [];
  let back = `/admin/clients/${client}`;
  if (UUID.test(request)) {
    const { data: r } = await sb.from("requests").select("number, design, design_id, design_version").eq("id", request).maybeSingle();
    if (!r) redirect("/admin/requests");
    back = `/admin/requests/${r.number}`;
    const d = r.design as { v: number; spec?: MirrorSpec } | null;
    // what the client designed, each piece on its line; a request from before CON-21 holds one mirror
    const wall = await sentDesign(sb, r);
    if (wall) lines = quoteLines(wall);
    else if (d?.spec) lines = [designLine(designRows(d.spec), d, d.spec.qty)];
    else {
      // no design: the sizes taken on the wall at the last measure visit, each with its price to set
      const { data: v } = await sb.from("appointments").select("measures").eq("request_id", request).eq("kind", "measure").eq("status", "done")
        .not("measures", "is", null).order("done_at", { ascending: false }).limit(1).maybeSingle();
      if (Array.isArray(v?.measures)) lines = measureLines(v.measures as Measure[]);
    }
  } else if (!UUID.test(client)) redirect("/admin/clients");
  const { data: number, error } = await sb.rpc("create_quote", {
    p_client: UUID.test(client) ? client : null as unknown as string,
    p_request: UUID.test(request) ? request : null as unknown as string,
    p_lines: lines as never,
  });
  if (error || !number) redirect(`${back}?erreur=devis`);
  revalidatePath("/admin/quotes");
  redirect(`/admin/quotes/${number}`);
}

const draftInput = z.object({
  id: z.string().regex(UUID),
  version: z.number().int().nonnegative(),
  lines: z.string().max(400_000),
  valid_until: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  lead_time: z.string().max(80),
  deposit_pct: z.number().int().min(0).max(100),
  note: z.string().max(2000),
});
export type QuoteDraft = Omit<z.infer<typeof draftInput>, "id" | "version">;

/**
 * The draft as it stands, saved by itself while it is written (spec D8). `version` is the one the
 * editor started from: when somebody else saved since, nothing is written and the answer says who.
 */
export async function saveDraft(id: string, version: number, draft: QuoteDraft): Promise<DraftReply<QuoteSums>> {
  await requireCan("sales.write");
  const t = await adminT();
  const input = draftInput.safeParse({ ...draft, id, version });
  if (!input.success) {
    const field = input.error.issues[0]?.path[0];
    return { error: field === "valid_until" ? t("La date de validité n'est pas une date.") : field === "deposit_pct" ? t("L'acompte est un pourcentage de 0 à 100.") : t("Le changement n'a pas été enregistré. Réessayez.") };
  }
  const d = input.data;
  const x = await load(d.id);
  if (!x) return { error: t("Ce devis n'existe plus.") };
  const parsed = parseLines(d.lines, t);
  if ("error" in parsed) return { error: parsed.error, line: parsed.line };
  const { data, error } = await x.sb.rpc("save_quote", {
    p_id: x.q.id, p_version: d.version,
    p: { lines: parsed.lines, valid_until: d.valid_until, lead_time: d.lead_time.trim(), deposit_pct: d.deposit_pct, note: d.note.trim() } as never,
  });
  if (error?.message === "stale" || error?.message === "not_draft") return { conflict: await why(x.sb, error, x.q.id) };
  if (error || data === null) return { error: await why(x.sb, error ?? {}, x.q.id) };
  refresh(x.q);
  return { ok: quoteSums(parsed.lines, d.deposit_pct), version: data };
}

/** WhatsApp, the mail app or by hand: the tap that sends it marks it sent */
export async function markSent(id: string, version: number, channel: Channel): Promise<{ error?: string }> {
  await requireCan("sales.write");
  if (!(channel in CHANNEL)) return { error: fr("Moyen d'envoi inconnu.") };
  const x = await load(id);
  if (!x) return { error: fr("Ce devis n'existe plus.") };
  const { error } = await x.sb.rpc("send_quote", { p_id: x.q.id, p_version: version, p_channel: channel });
  if (error) return { error: await why(x.sb, error, x.q.id) };
  refresh(x.q);
  return {};
}

/** sent from the admin through Resend, then marked sent */
export async function emailQuote(_: ActState, f: FormData): Promise<ActState> {
  const me = await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Ce devis n'existe plus.") };
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const { data: c } = await x.sb.from("clients").select("email").eq("id", x.q.client_id).maybeSingle();
  const to = c?.email;
  if (!to) return { seq, error: fr("Ce client n'a pas d'e-mail.") };
  const subject = text(f, "subject", 200), body = text(f, "body", 8000);
  if (!subject || !body) return { seq, error: fr("Écrivez un objet et un message.") };
  if (x.q.status !== "draft" && x.q.status !== "sent") return { seq, error: refusal({ message: "not_draft" }, formatMAD) };
  const sender = emailSender();
  if (!sender) return { seq, error: fr("Les e-mails ne sont pas encore branchés sur ce site.") };
  const log = (row: { ok: boolean; external_id?: string; detail?: Record<string, string> }) =>
    supabaseService().from("integration_events").insert({ service: "email", direction: "out", kind: "quote", ...row });
  try {
    const [{ email: replyTo }, pdf] = await Promise.all([getBusiness(), quoteFile(x.sb, { id: x.q.id })]);
    if (!pdf) return { seq, error: fr("Le PDF du devis n'a pas pu être fait. Réessayez.") };
    const { id } = await sender.send({ to, subject, text: body, html: textToHtml(body), replyTo, attachments: [{ filename: pdf.name, content: pdf.data }] });
    await log({ ok: true, external_id: id, detail: { quote: x.q.number, by: me.id } });
  } catch (e) {
    await log({ ok: false, detail: { quote: x.q.number, message: String(e).slice(0, 500) } });
    return { seq, error: fr("L'e-mail n'est pas parti. Le détail est dans Réglages, Services externes.") };
  }
  const { error } = await x.sb.rpc("send_quote", { p_id: x.q.id, p_version: version, p_channel: "email" });
  const t = await adminT();
  if (error) return { seq, error: t("L'e-mail est parti, mais le devis n'a pas été marqué envoyé : {why}", { why: await why(x.sb, error, x.q.id) }) };
  refresh(x.q);
  return { seq, ok: t("Devis envoyé à {to}.", { to }) };

}

export async function reviseQuote(f: FormData): Promise<void> {
  await requireCan("sales.write");
  const x = await load(f.get("id"));
  if (!x) redirect("/admin/quotes");
  const { data: number, error } = await x.sb.rpc("revise_quote", { p_id: x.q.id });
  if (error || !number) redirect(`/admin/quotes/${x.q.number}?erreur=version`);
  refresh(x.q);
  redirect(`/admin/quotes/${number}`);
}

export async function acceptQuote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Ce devis n'existe plus.") };
  const version = int(f.get("version"));
  if (version === null) return { seq, error: fr("Rechargez la page.") };
  const { data: number, error } = await x.sb.rpc("accept_quote", { p_id: x.q.id, p_version: version });
  if (error || !number) return { seq, error: error ? await why(x.sb, error, x.q.id) : fr("La commande n'a pas été créée. Réessayez.") };
  refresh(x.q);
  revalidatePath("/admin/orders");
  after(() => sendStageUpdate(number, "confirmed"));
  after(() => reserveByNumber(number));
  redirect(`/admin/orders/${number}`);
}

export async function declineQuote(_: ActState, f: FormData): Promise<ActState> {
  await requireCan("sales.write");
  const seq = seqOf(f);
  const x = await load(f.get("id"));
  if (!x) return { seq, error: fr("Ce devis n'existe plus.") };
  const { error } = await x.sb.rpc("decline_quote", { p_id: x.q.id, p_reason: text(f, "reason", 500) });
  if (error) return { seq, error: await why(x.sb, error, x.q.id) };
  refresh(x.q);
  return { seq, ok: fr("Devis classé refusé.") };
}
