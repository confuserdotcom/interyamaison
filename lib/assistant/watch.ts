import type { PushPayload } from "@/lib/integrations/push";
import { type Figures, type Settings, alertPush, alertsOf } from "./figures";

const KEY = "assistant_cost";
type Deps = {
  read(now: Date): Promise<{ on: boolean; figures: Figures; settings: Settings }>;
  /** the ledger of the automations: takes the subjects nobody was told about yet */
  claim(key: string, subjects: string[]): Promise<string[]>;
  done(key: string, subjects: string[], ok: boolean, detail?: Record<string, unknown>): Promise<void>;
  notify(alert: typeof KEY, p: PushPayload): Promise<{ sent: number }>;
};

/**
 * The hourly look at what the assistant costs (CON-341): tells the owner's devices, once per alert.
 * When no device took it, the alerts are given back for the next hour; the page shows them anyway.
 */
export async function watchCost(now: Date, d: Deps): Promise<{ found: number; told: number }> {
  const { on, figures, settings } = await d.read(now);
  if (!on) return { found: 0, told: 0 };
  const all = alertsOf(figures, settings);
  if (!all.length) return { found: 0, told: 0 };
  const got = await d.claim(KEY, all.map((a) => a.subject));
  if (!got.length) return { found: all.length, told: 0 };
  const { sent } = await d.notify(KEY, alertPush(all.filter((a) => got.includes(a.subject)))).catch(() => ({ sent: 0 }));
  await d.done(KEY, got, sent > 0, sent > 0 ? { sent } : undefined);
  return { found: all.length, told: sent > 0 ? got.length : 0 };
}
