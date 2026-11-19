import { timingSafeEqual } from "node:crypto";
import type { EmailSender } from "@/lib/integrations/email";
import { textToHtml } from "@/lib/requests/templates";
import { type Due, type Mail, balanceAlert, followUpMessage, lateAlert, unansweredAlert, weeklySummary } from "./messages";

export const KEYS = ["unanswered", "quote_followup", "late_orders", "balance_due", "weekly_summary"] as const;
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
  /** writes the sent e-mail into the quote's request timeline, so the team sees it */
  note(quoteId: string, text: string, emailId: string): Promise<void>;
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

  // to clients: one e-mail per quote, only to those who gave an address
  const mailable = due.quote_followup.filter((q) => q.email);
  const t = tally("quote_followup", mailable.length);
  for (const q of mailable) {
    const got = await d.db.claim("quote_followup", [q.subject]).catch(() => [] as string[]);
    if (!got.length) continue;
    try {
      const token = await d.db.token(q.subject);
      if (!token) throw new Error("no_link");
      const m = followUpMessage({ lang: q.lang, client: q.client, atelier: d.atelier.name, number: q.number, url: d.track(token) });
      const { id } = await sender.send({ to: q.email!, subject: m.subject, text: m.text, html: textToHtml(m.text), replyTo: d.atelier.email });
      await d.db.done("quote_followup", got, true, { email_id: id });
      await d.db.note(q.subject, m.text, id).catch(() => {});
      await d.db.log({ kind: "quote_followup", ok: true, external_id: id, detail: { quote: q.number } });
      t.sent++;
    } catch (e) {
      await d.db.done("quote_followup", got, false).catch(() => {});
      await d.db.log({ kind: "quote_followup", ok: false, detail: { quote: q.number, message: String(e).slice(0, 500) } }).catch(() => {});
      t.failed++;
    }
  }
  return report;
}

/** the bearer secret, compared in constant time; no secret configured means the route is off */
export function authorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || secret.length < 16 || !header?.startsWith("Bearer ")) return false;
  const a = Buffer.from(header.slice(7)), b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}
