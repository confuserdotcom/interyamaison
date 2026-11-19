/** The stages a client sees on their link, in order. Internal ones (on hold, cancelled) never show as a stage. */
export const STAGES = ["received", "quoted", "confirmed", "in_production", "ready", "out_for_delivery", "delivered"] as const;
export type Stage = (typeof STAGES)[number];

/** what client_view() returns for an open link (only the fields the stages need) */
export type ThreadFacts = {
  request: { at: string } | null;
  quote: { status: string; sent_at: string | null } | null;
  order: { status: string; at: string; steps: { to: string; at: string }[] } | null;
};

export type StageRow = { stage: Stage; at: string | null; done: boolean; current: boolean };

/** an order's status as a client stage; on hold and cancelled have none */
const asStage = (s: string): Stage | null =>
  s === "done" ? "delivered" : (STAGES as readonly string[]).includes(s) && s !== "received" && s !== "quoted" ? (s as Stage) : null;

/**
 * Where the thread stands for the client, with the date each stage was reached.
 * A stage skipped by the team counts as done, without a date. When the team
 * moved an order back a step, the later stages are no longer done. On hold or
 * cancelled, the client sees the last real stage, with a flag.
 */
export function clientStages(t: ThreadFacts): { rows: StageRow[]; current: Stage; onHold: boolean; cancelled: boolean } {
  const at: Partial<Record<Stage, string>> = {};
  const first = t.request?.at ?? t.quote?.sent_at ?? null;
  if (first) at.received = first;
  const quoted = t.quote && t.quote.status !== "draft" ? t.quote.sent_at : null;
  if (quoted) at.quoted = quoted;

  let current: Stage = quoted ? "quoted" : "received";
  let onHold = false, cancelled = false;
  if (t.order) {
    at.confirmed = t.order.at;
    current = "confirmed";
    // the latest date each stage was entered
    for (const s of t.order.steps) {
      const st = asStage(s.to);
      if (st) at[st] = s.at;
    }
    const now = asStage(t.order.status);
    if (now) current = now;
    else {
      onHold = t.order.status === "on_hold";
      cancelled = t.order.status === "cancelled";
      // the last step that was a real stage
      const last = [...t.order.steps].reverse().map((s) => asStage(s.to)).find(Boolean);
      if (last) current = last;
    }
  }
  const ci = STAGES.indexOf(current);
  const rows = STAGES.map((stage, i) => ({ stage, at: i <= ci ? at[stage] ?? null : null, done: i <= ci, current: i === ci }));
  return { rows, current, onHold, cancelled };
}

/** what the client can do now: accept the quote, pay, or nothing */
export function clientMoney(o: { agreed_c: number; deposit_c: number; paid_c: number }) {
  const left = Math.max(o.agreed_c - o.paid_c, 0);
  const depositLeft = Math.max(o.deposit_c - o.paid_c, 0);
  return { left, depositLeft, due: depositLeft > 0 ? depositLeft : left, kind: depositLeft > 0 ? ("deposit" as const) : ("balance" as const) };
}
