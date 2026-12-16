import { clientStages } from "@/lib/track/stages";

/** The atelier order behind a converted web order, as the client may see it: its status and when each step was reached. */
export type AtelierFacts = { status: string; at: string; steps: { to: string; at: string }[] };

const DAY = 86_400_000;
/** a web order's page, alone: a week after it was placed */
const WEB_DAYS = 7;
/** after the work is finished: as long as the tracking link (client_links, 90 days after delivery) */
const AFTER_DAYS = 90;
const FINISHED = ["delivered", "done", "cancelled"];

/**
 * Where a converted web order stands (CON-220), with the same stages and rules
 * as the tracking page (lib/track/stages.ts). It starts at "order confirmed":
 * a web order had no request and no quote.
 */
export function atelierProgress(o: AtelierFacts) {
  const s = clientStages({ request: null, quote: null, order: o });
  return { ...s, rows: s.rows.filter((r) => r.stage !== "received" && r.stage !== "quoted") };
}

/**
 * Whether the client's order page still opens. Alone, a web order shows for a
 * week. Once the atelier has taken it on, it shows while the work goes on, and
 * for 90 days after it is delivered or cancelled.
 */
export function orderPageOpen(placedAt: string, atelier: AtelierFacts | null, now = Date.now()): boolean {
  if (!atelier) return now - Date.parse(placedAt) <= WEB_DAYS * DAY;
  if (!FINISHED.includes(atelier.status)) return true;
  const last = Math.max(Date.parse(atelier.at), ...atelier.steps.map((s) => Date.parse(s.at)));
  return now - last <= AFTER_DAYS * DAY;
}
