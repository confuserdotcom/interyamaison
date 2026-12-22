import { timingSafeEqual } from "node:crypto";
import type { EmailSender } from "@/lib/integrations/email";
import type { PushPayload } from "@/lib/integrations/push";
import type { Alert } from "@/lib/push/alerts";
import { balancePush, briefPush, latePush, unansweredPush, weeklyPush } from "@/lib/push/messages";
import { textToHtml } from "@/lib/requests/templates";
import { TEMPLATES } from "@/lib/whatsapp/messages";
import { type BalanceReminder, type DeliveryReminder, type VisitReminder, balanceReminderMail, balanceReminderWhatsApp, deliveryReminderMail, deliveryReminderWhatsApp, visitReminderMail, visitReminderWhatsApp } from "./reminders";
import { type Due, type Mail, balanceAlert, followUpMessage, followUpWhatsApp, lateAlert, reviewMessage, reviewWhatsApp, unansweredAlert, weeklySummary } from "./messages";

export const KEYS = ["unanswered", "quote_followup", "late_orders", "balance_due", "weekly_summary", "review_request", "morning_brief",
  "balance_reminder", "delivery_reminder", "visit_reminder"] as const;
export type Key = (typeof KEYS)[number];
type On = { quote: string } | { order: string } | { request: string };
export type Settings = Record<string, { on: boolean; wait: number }>;
export type Report = { off?: true; error?: string } & Partial<Record<Key, { due: number; sent: number; failed: number }>>;

export interface AutomationDb {
  due(now: Date): Promise<Due & { automations: Settings; balance_reminder?: BalanceReminder[]; delivery_reminder?: DeliveryReminder[]; visit_reminder?: VisitReminder[] }>;
  /** takes the subjects for this run; returns only those no other run holds */
  claim(key: Key, subjects: string[]): Promise<string[]>;
  done(key: Key, subjects: string[], ok: boolean, detail?: Record<string, unknown>): Promise<void>;
  /** the private link token for a quote's thread, or null */
  token(quoteId: string): Promise<string | null>;
  /** writes the sent e-mail into the timeline (the quote's request, or the order), so the team sees it */
  note(on: On, text: string, emailId: string, key: Key): Promise<void>;
  log(row: { kind: string; ok: boolean; external_id?: string; detail?: Record<string, string> }): Promise<void>;
  /** a WhatsApp message, free inside the client's window (or a template if switched on); false means it did not go */
  whatsapp(p: { phone: string; lang: string; text: string; template: { name: string; params: string[] } | null; on: On }): Promise<boolean>;
}

type Deps = {
  db: AutomationDb; sender: EmailSender | null; now: Date; admin: string; track: (token: string) => string;
  /** place: the showroom's address, for the visit reminder */
  atelier: { name: string; email: string; place?: string | null };
  /** phone alerts to the team (null without keys); resolves with how many devices got it */
  notify?: ((alert: Alert, p: PushPayload, user?: string) => Promise<{ sent: number }>) | null;
  /**
   * The review ask goes to real clients only when the owner said yes (REVIEW_ASK_SEND=on, ADR 0035).
   * Off, its list is left alone: nothing claimed, and the admin shows it under "Avis à demander".
   */
  reviewAsk?: boolean;
};

/**
 * One pass of the scheduler: asks what is due, claims it, sends it, and marks it. Never throws;
 * whatever fails is given back to the next hour. Without e-mail nothing is claimed, so nothing
 * is lost: the lists in the admin still show it.
 */
export async function runAutomations(d: Deps): Promise<Report> {
  if (!d.sender && !d.notify) return { off: true };
  const sender = d.sender;
  let due: Awaited<ReturnType<AutomationDb["due"]>>;
  try {
    due = await d.db.due(d.now);
  } catch (e) {
    return { error: String(e).slice(0, 300) };
  }
  const report: Report = {};
  const tally = (k: Key, n: number) => (report[k] = { due: n, sent: 0, failed: 0 });

  /** one digest to the atelier (e-mail and phones) for the rows this run could claim */
  async function digest<T>(key: Key & Alert, rows: T[], subjectOf: (r: T) => string, mail: (rows: T[]) => Mail, push: (rows: T[]) => PushPayload, claimAs?: string) {
    const t = tally(key, rows.length);
    if (!rows.length) return;
    const wanted = claimAs ? [claimAs] : rows.map(subjectOf);
    const got = await d.db.claim(key, wanted).catch(() => [] as string[]);
    if (!got.length) return;
    const mine = claimAs ? rows : rows.filter((r) => got.includes(subjectOf(r)));
    let ok = false, id: string | undefined;
    if (sender) {
      try {
        const m = mail(mine);
        ({ id } = await sender.send({ to: d.atelier.email, subject: m.subject, text: m.text, html: textToHtml(m.text) }));
        ok = true;
        await d.db.log({ kind: key, ok: true, external_id: id, detail: { count: String(mine.length) } }).catch(() => {});
      } catch (e) {
        await d.db.log({ kind: key, ok: false, detail: { message: String(e).slice(0, 500) } }).catch(() => {});
      }
    }
    if (d.notify && (await d.notify(key, push(mine)).catch(() => ({ sent: 0 }))).sent > 0) ok = true;
    await d.db.done(key, got, ok, ok ? { ...(id ? { email_id: id } : {}), count: mine.length } : undefined).catch(() => {});
    if (ok) t.sent = mine.length; else t.failed = mine.length;
  }

  const hours = due.automations.unanswered?.wait ?? 24;
  await digest("unanswered", due.unanswered, (r) => r.subject, (rows) => unansweredAlert(rows, d.admin, hours), (rows) => unansweredPush(rows.length, hours));
  await digest("late_orders", due.late_orders, (r) => r.number, (rows) => lateAlert(rows, d.admin), (rows) => latePush(rows.length), due.late_subject);
  await digest("balance_due", due.balance_due, (r) => r.subject, (rows) => balanceAlert(rows, d.admin), (rows) => balancePush(rows.length));
  const w = due.weekly_summary;
  await digest("weekly_summary", w ? [w] : [], (r) => r.subject, ([x]) => weeklySummary(x, d.admin), () => weeklyPush());

  // to clients: free WhatsApp when their window is open, else one e-mail to those who gave an address;
  // a client with neither is given back, and stays in the admin's lists for the one-tap button
  type ClientRow = { subject: string; number: string | null; client: string; lang: string; email: string | null; phone?: string | null };
  async function toClients<T extends ClientRow>(key: Key, rows: T[], how: {
    /** the client's page; null sends without it, unless the message needs it */
    link: (r: T) => Promise<string | null>; needsLink: boolean;
    mail: (r: T, url: string | null) => Mail; wa: (r: T, url: string | null) => string;
    template: (r: T) => { name: string; params: string[] }; on: (r: T) => On | null;
  }) {
    const reachable = rows.filter((r) => r.email || r.phone);
    const t = tally(key, reachable.length);
    for (const q of reachable) {
      const got = await d.db.claim(key, [q.subject]).catch(() => [] as string[]);
      if (!got.length) continue;
      const number = q.number ?? "";
      try {
        const url = await how.link(q);
        if (!url && how.needsLink) throw new Error("no_link");
        const on = how.on(q);
        if (q.phone && on && await d.db.whatsapp({ phone: q.phone, lang: q.lang, text: how.wa(q, url), template: how.template(q), on }).catch(() => false)) {
          await d.db.done(key, got, true, { whatsapp: true });
          await d.db.log({ kind: key, ok: true, detail: { number, channel: "whatsapp" } });
          t.sent++;
          continue;
        }
        if (!q.email) {
          await d.db.done(key, got, false);
          continue;
        }
        const m = how.mail(q, url);
        const { id } = await sender!.send({ to: q.email, subject: m.subject, text: m.text, html: textToHtml(m.text), replyTo: d.atelier.email });
        await d.db.done(key, got, true, { email_id: id });
        if (on) await d.db.note(on, m.text, id, key).catch(() => {});
        await d.db.log({ kind: key, ok: true, external_id: id, detail: { number } });
        t.sent++;
      } catch (e) {
        await d.db.done(key, got, false).catch(() => {});
        await d.db.log({ kind: key, ok: false, detail: { number, message: String(e).slice(0, 500) } }).catch(() => {});
        t.failed++;
      }
    }
  }
  const atelier = d.atelier.name, place = d.atelier.place ?? null;
  const ofQuote = async (quote: string) => {
    const token = await d.db.token(quote);
    return token ? d.track(token) : null;
  };
  const own = async (r: { token: string | null }) => (r.token ? d.track(r.token) : null);
  // clients hear by e-mail or WhatsApp, never by push; without e-mail this part stays as before
  if (sender) {
    await toClients("quote_followup", due.quote_followup, {
      link: (q) => ofQuote(q.subject), needsLink: true,
      mail: (q, url) => followUpMessage({ lang: q.lang, client: q.client, atelier, number: q.number, url: url! }),
      wa: (q, url) => followUpWhatsApp({ lang: q.lang, client: q.client, atelier, number: q.number, url: url! }),
      template: (q) => TEMPLATES.quote_followup(q.client, q.number), on: (q) => ({ quote: q.subject }),
    });
    if (d.reviewAsk) await toClients("review_request", due.review_request ?? [], {
      link: (r) => ofQuote(r.quote), needsLink: true,
      mail: (r, url) => reviewMessage({ lang: r.lang, client: r.client, atelier, number: r.number, url: url! }),
      wa: (r, url) => reviewWhatsApp({ lang: r.lang, client: r.client, atelier, number: r.number, url: url! }),
      template: (r) => TEMPLATES.review_request(r.client, r.number), on: (r) => ({ order: r.subject }),
    });
    await toClients("balance_reminder", due.balance_reminder ?? [], {
      link: own, needsLink: false,
      mail: (r, url) => balanceReminderMail(r, { atelier, url }), wa: (r, url) => balanceReminderWhatsApp(r, { atelier, url }),
      template: (r) => TEMPLATES.balance_reminder(r.client, r.number, r.owed_c), on: (r) => ({ order: r.order }),
    });
    await toClients("delivery_reminder", due.delivery_reminder ?? [], {
      link: own, needsLink: false,
      mail: (r, url) => deliveryReminderMail(r, { atelier, url }), wa: (r, url) => deliveryReminderWhatsApp(r, { atelier, url }),
      template: (r) => TEMPLATES.delivery_reminder(r.client, r.number, r.on, r.lang), on: (r) => ({ order: r.order }),
    });
    await toClients("visit_reminder", due.visit_reminder ?? [], {
      link: own, needsLink: false,
      mail: (r, url) => visitReminderMail(r, { atelier, url, place }), wa: (r, url) => visitReminderWhatsApp(r, { atelier, url, place }),
      template: (r) => TEMPLATES.visit_reminder(r.client, r.starts_at, r.lang),
      // a visit without a request has no thread to write into: no WhatsApp from here, e-mail only
      on: (r) => (r.request ? { request: r.request } : null),
    });
  }

  // the morning brief: one per person per day, to their own devices
  if (d.notify) {
    const rows = due.morning_brief ?? [];
    const t = tally("morning_brief", rows.length);
    for (const b of rows) {
      const got = await d.db.claim("morning_brief", [b.subject]).catch(() => [] as string[]);
      if (!got.length) continue;
      const p = briefPush(b);
      const r = p ? await d.notify("morning_brief", p, b.user).catch(() => ({ sent: 0 })) : { sent: 0 };
      // once a day whatever happened: a phone that is off is not asked again every hour
      await d.db.done("morning_brief", got, true, { sent: r.sent, empty: !p }).catch(() => {});
      if (p) t.sent++;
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
