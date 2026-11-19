import { describe, expect, test } from "vitest";
import { clientMoney, clientStages } from "./stages";

const req = { at: "2026-11-01T09:00:00Z" };
const sent = { status: "sent", sent_at: "2026-11-02T09:00:00Z" };
const done = (r: ReturnType<typeof clientStages>) => r.rows.filter((x) => x.done).map((x) => x.stage);

describe("clientStages", () => {
  test("a request alone is received; a draft quote doesn't count", () => {
    const r = clientStages({ request: req, quote: null, order: null });
    expect(r.current).toBe("received");
    expect(r.rows[0]).toEqual({ stage: "received", at: req.at, done: true, current: true });
    expect(clientStages({ request: req, quote: { status: "draft", sent_at: null }, order: null }).current).toBe("received");
  });

  test("a sent quote, then an order moving through its steps", () => {
    expect(clientStages({ request: req, quote: sent, order: null }).current).toBe("quoted");
    const r = clientStages({
      request: req, quote: { status: "accepted", sent_at: sent.sent_at },
      order: { status: "ready", at: "2026-11-03T09:00:00Z", steps: [
        { to: "in_production", at: "2026-11-04T09:00:00Z" }, { to: "ready", at: "2026-11-09T09:00:00Z" },
      ] },
    });
    expect(r.current).toBe("ready");
    expect(done(r)).toEqual(["received", "quoted", "confirmed", "in_production", "ready"]);
    expect(r.rows.find((x) => x.stage === "ready")?.at).toBe("2026-11-09T09:00:00Z");
    expect(r.rows.find((x) => x.stage === "delivered")).toMatchObject({ done: false, at: null });
  });

  test("a skipped step is done without a date; done counts as delivered", () => {
    const r = clientStages({ request: req, quote: sent, order: { status: "done", at: "2026-11-03T09:00:00Z", steps: [{ to: "done", at: "2026-11-20T09:00:00Z" }] } });
    expect(r.current).toBe("delivered");
    expect(r.rows.find((x) => x.stage === "in_production")).toMatchObject({ done: true, at: null });
    expect(r.rows.find((x) => x.stage === "delivered")?.at).toBe("2026-11-20T09:00:00Z");
  });

  test("moved back a step: later stages are no longer done", () => {
    const r = clientStages({ request: req, quote: sent, order: { status: "in_production", at: "2026-11-03T09:00:00Z", steps: [
      { to: "ready", at: "2026-11-05T09:00:00Z" }, { to: "in_production", at: "2026-11-06T09:00:00Z" },
    ] } });
    expect(r.current).toBe("in_production");
    expect(r.rows.find((x) => x.stage === "ready")?.done).toBe(false);
  });

  test("on hold or cancelled keeps the last real stage, with a flag", () => {
    const steps = [{ to: "in_production", at: "2026-11-04T09:00:00Z" }, { to: "on_hold", at: "2026-11-05T09:00:00Z" }];
    const h = clientStages({ request: req, quote: sent, order: { status: "on_hold", at: "2026-11-03T09:00:00Z", steps } });
    expect([h.current, h.onHold, h.cancelled]).toEqual(["in_production", true, false]);
    const c = clientStages({ request: null, quote: sent, order: { status: "cancelled", at: "2026-11-03T09:00:00Z", steps: [] } });
    expect([c.current, c.onHold, c.cancelled]).toEqual(["confirmed", false, true]);
    // no request: received is the day the quote went out
    expect(c.rows[0].at).toBe(sent.sent_at);
  });
});

describe("clientMoney", () => {
  test("the deposit first, then the balance, never below zero", () => {
    expect(clientMoney({ agreed_c: 255000, deposit_c: 127500, paid_c: 0 })).toEqual({ left: 255000, depositLeft: 127500, due: 127500, kind: "deposit" });
    expect(clientMoney({ agreed_c: 255000, deposit_c: 127500, paid_c: 127500 })).toEqual({ left: 127500, depositLeft: 0, due: 127500, kind: "balance" });
    expect(clientMoney({ agreed_c: 255000, deposit_c: 127500, paid_c: 300000 }).left).toBe(0);
  });
});
