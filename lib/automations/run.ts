import { timingSafeEqual } from "node:crypto";
import type { EmailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { type Due, type Mail, balanceAlert, followUpMessage, lateAlert, reviewMessage, unansweredAlert, weeklySummary } from "./messages";

export const KEYS = ["unanswered", "quote_followup", "late_orders", "balance_due", "weekly_summary", "review_request"] as const;
export type Key = (typeof KEYS)[number];
export type Settings = Record<string, { on: boolean; wait: number }>;
export type Report = { off?: true; error?: string } & Partial<Record<Key, { due: number; sent: number; failed: number }>>;

export interface AutomationDb {
  due(now: Date): Promise<Due & { automations: Settings }>;
  /** takes the subjects for this run; returns only those no other run holds */
  claim(key: Key, subjects: string[]): Promise<string[]>;
  done(key: Key, subjects: string[], ok: boolean, detail?: Record<string, unknown>): Promise<void>;
  /** the private link token for a quote's thread, or null */
  token(quoteId: string): Promise<string | null>;
  /** writes the sent e-mail into the timeline (the quote's request, or the order), so the team sees it */
  note(on: { quote: string } | { order: string }, text: string, emailId: string): Promise<void>;
  log(row: { kind: string; ok: boolean; external_id?: string; detail?: Record<string, string> }): Promise<void>;
}

type Deps = { db: AutomationDb; sender: EmailSender | null; now: Date; atelier: { name: string; email: string }; admin: string; track: (token: string) => string };

/**
 * One pass of the scheduler: asks what is due, claims it, sends it, and marks it. Never throws;
 * whatever fails is given back to the next hour. Without e-mail nothing is claimed, so nothing
 * is lost: the lists in the admin still show it.
 */
export async function runAutomations(d: Deps): Promise<Report> {
  if (!d.sender) return { off: true };
  const sender = d.sender;
  let due: Awaited<ReturnType<AutomationDb["due"]>>;
  try {
    due = await d.db.due(d.now);
  } catch (e) {
    return { error: String(e).slice(0, 300) };
  }
  const report: Report = {};
  const tally = (k: Key, n: number) => (report[k] = { due: n, sent: 0, failed: 0 });

  /** one digest to the atelier for the rows this run could claim */
  async function digest<T>(key: Key, rows: T[], subjectOf: (r: T) => string, mail: (rows: T[]) => Mail, claimAs?: string) {
    const t = tally(key, rows.length);
    if (!rows.length) return;
    const wanted = claimAs ? [claimAs] : rows.map(subjectOf);
    const got = await d.db.claim(key, wanted).catch(() => [] as string[]);
    if (!got.length) return;
    const mine = claimAs ? rows : rows.filter((r) => got.includes(subjectOf(r)));
    const m = mail(mine);
    try {
      const { id } = await sender.send({ to: d.atelier.email, subject: m.subject, text: m.text, html: textToHtml(m.text) });
      await d.db.done(key, got, true, { email_id: id, count: mine.length });
      await d.db.log({ kind: key, ok: true, external_id: id, detail: { count: String(mine.length) } });
      t.sent = mine.length;
    } catch (e) {
      await d.db.done(key, got, false).catch(() => {});
      await d.db.log({ kind: key, ok: false, detail: { message: String(e).slice(0, 500) } }).catch(() => {});
      t.failed = mine.length;
    }
  }

  const hours = due.automations.unanswered?.wait ?? 24;
  await digest("unanswered", due.unanswered, (r) => r.subject, (rows) => unansweredAlert(rows, d.admin, hours));
  await digest("late_orders", due.late_orders, (r) => r.number, (rows) => lateAlert(rows, d.admin), due.late_subject);
  await digest("balance_due", due.balance_due, (r) => r.subject, (rows) => balanceAlert(rows, d.admin));
  const w = due.weekly_summary;
  await digest("weekly_summary", w ? [w] : [], (r) => r.subject, ([x]) => weeklySummary(x, d.admin));

  // to clients: one e-mail each, only to those who gave an address
  async function toClients<T extends { subject: string; number: string; email: string | null }>(
    key: Key, rows: T[], quoteOf: (r: T) => string, mail: (r: T, url: string) => Mail, on: (r: T) => { quote: string } | { order: string },
  ) {
    const mailable = rows.filter((r) => r.email);
    const t = tally(key, mailable.length);
    for (const q of mailable) {
      const got = await d.db.claim(key, [q.subject]).catch(() => [] as string[]);
      if (!got.length) continue;
      try {
        const token = await d.db.token(quoteOf(q));
        if (!token) throw new Error("no_link");
        const m = mail(q, d.track(token));
        const { id } = await sender.send({ to: q.email!, subject: m.subject, text: m.text, html: textToHtml(m.text), replyTo: d.atelier.email });
        await d.db.done(key, got, true, { email_id: id });
        await d.db.note(on(q), m.text, id).catch(() => {});
        await d.db.log({ kind: key, ok: true, external_id: id, detail: { number: q.number } });
        t.sent++;
      } catch (e) {
        await d.db.done(key, got, false).catch(() => {});
        await d.db.log({ kind: key, ok: false, detail: { number: q.number, message: String(e).slice(0, 500) } }).catch(() => {});
        t.failed++;
      }
    }
  }
  const atelier = d.atelier.name;
  await toClients("quote_followup", due.quote_followup, (q) => q.subject,
    (q, url) => followUpMessage({ lang: q.lang, client: q.client, atelier, number: q.number, url }), (q) => ({ quote: q.subject }));
  await toClients("review_request", due.review_request ?? [], (r) => r.quote,
    (r, url) => reviewMessage({ lang: r.lang, client: r.client, atelier, number: r.number, url }), (r) => ({ order: r.subject }));
  return report;
}

/** the bearer secret, compared in constant time; no secret configured means the route is off */
export function authorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7)), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
