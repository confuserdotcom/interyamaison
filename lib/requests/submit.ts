import "server-only";
import { createHmac } from "node:crypto";
import { formatPhone } from "@/lib/admin/phone";
import type { EmailSender } from "@/lib/integrations/email";
import { SITE_URL } from "@/lib/site";
import type { CleanRequest } from "./parse";
import { SOURCE, briefRows } from "./labels";
import { fill, textToHtml } from "./templates";

export type SendResult =
  | { ok: true; number: string | null }
  | { ok: false; error: "invalid"; fields: string[] }
  | { ok: false; error: "off" | "rate" | "failed" };

/** a visitor's address, kept only as a keyed hash for the rate limit (law 09-08: no raw IPs) */
export function ipHash(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("base64url").slice(0, 22);
}

/** the first address in x-forwarded-for is the visitor's (Vercel sets it) */
export const clientIp = (forwarded: string | null) => forwarded?.split(",")[0]?.trim() || null;

type Saved = { id: string; number: string; spam: boolean };
type Log = (row: { kind: string; ok: boolean; external_id?: string; detail?: Record<string, string> }) => Promise<unknown>;
type Event = (row: { request_id: string; kind: "auto_reply"; body: string; meta: Record<string, string> }) => Promise<unknown>;

/**
 * After a request is saved: tell the atelier, and confirm to the client when
 * they gave an e-mail. Runs after the response; a failure is logged and never
 * reaches the visitor, whose request is already safe in the database.
 */
export async function notifyNewRequest(
  r: Saved, v: CleanRequest, deps: { sender: EmailSender | null; atelier: { name: string; email: string }; log: Log; event: Event; autoReply?: boolean },
) {
  if (r.spam || !deps.sender) return;
  const { sender, atelier, log } = deps;
  const vars = { name: v.name, number: r.number, atelier: atelier.name };
  const lines = [
    `${v.name}`,
    v.phone && `Téléphone : ${formatPhone(v.phone)}`,
    v.email && `E-mail : ${v.email}`,
    v.city && `Ville : ${v.city}`,
    v.topic && `Sujet : ${v.topic}`,
    ...briefRows(v.brief).map(([k, x]) => `${k} : ${x}`),
    v.files.length > 0 && `Fichiers joints : ${v.files.length}`,
    v.reply_by && `Répondre par : ${v.reply_by === "phone" ? "téléphone" : "e-mail"}`,
    v.message && `\n${v.message}`,
    `\nOuvrir la demande : ${SITE_URL}/admin/requests/${r.number}`,
  ].filter(Boolean).join("\n");
  const jobs: Promise<void>[] = [
    sender.send({
      to: atelier.email, subject: `Nouvelle demande ${r.number} de ${v.name} (${SOURCE[v.source]})`,
      text: lines, html: textToHtml(lines), ...(v.email ? { replyTo: v.email } : {}),
    }).then(
      ({ id }) => void log({ kind: "alert", ok: true, external_id: id }),
      (e) => void log({ kind: "alert", ok: false, detail: { message: String(e).slice(0, 500), request: r.number } }),
    ),
  ];
  if (v.email && deps.autoReply !== false) {
    const subject = fill("autoSubject", v.lang, vars), text = fill("autoBody", v.lang, vars);
    jobs.push(sender.send({ to: v.email, subject, text, html: textToHtml(text), replyTo: atelier.email }).then(
      async ({ id }) => { await log({ kind: "auto_reply", ok: true, external_id: id }); await deps.event({ request_id: r.id, kind: "auto_reply", body: subject, meta: { email_id: id } }); },
      (e) => void log({ kind: "auto_reply", ok: false, detail: { message: String(e).slice(0, 500), request: r.number } }),
    ));
  }
  await Promise.all(jobs);
}
