import type { PushPayload, PushResult, PushSender } from "@/lib/integrations/push";
import type { Alert } from "./alerts";

export type Recipient = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };
export interface NotifyDb {
  recipients(alert: Alert, user?: string): Promise<Recipient[]>;
  result(id: string, r: PushResult): Promise<void>;
  log(row: { kind: string; ok: boolean; detail: Record<string, string> }): Promise<void>;
}
export type Tally = { sent: number; gone: number; failed: number };

/** one alert to everyone who wants it (or one person's devices); never throws */
export async function notify(alert: Alert, payload: PushPayload, d: { push: PushSender | null; db: NotifyDb }, user?: string): Promise<Tally> {
  const t: Tally = { sent: 0, gone: 0, failed: 0 };
  if (!d.push) return t;
  const push = d.push;
  try {
    const subs = await d.db.recipients(alert, user);
    if (!subs.length) return t;
    await Promise.all(subs.map(async (s) => {
      const r = await push.send(s, payload);
      t[r === "ok" ? "sent" : r]++;
      await d.db.result(s.id, r).catch(() => {});
    }));
    await d.db.log({ kind: alert, ok: t.failed === 0 && t.gone === 0, detail: { sent: String(t.sent), gone: String(t.gone), failed: String(t.failed) } }).catch(() => {});
  } catch {
    /* a broken database never blocks what triggered the alert */
  }
  return t;
}
