import { describe, expect, it } from "vitest";
import {
  DELIVERED_DAYS,
  QUOTE_CHASE_DAYS,
  STAGES,
  STAGE_LABEL,
  clientStage,
  type StageEvent,
} from "./stage";

const today = new Date("2026-12-09T10:00:00Z");
const daysAgo = (n: number) => new Date(today.getTime() - n * 86_400_000).toISOString();
const client = { id: "c1", phone: "+212612345678" };
const mine = { clientId: "c1", phone: null };

const request = (n: number, status: "new" | "waiting" | "quoted" | "lost" | "spam" = "new"): StageEvent => ({ kind: "request", at: daysAgo(n), status, ...mine });
const quote = (n: number, status: "draft" | "sent" | "accepted" | "declined" | "superseded" = "sent"): StageEvent => ({ kind: "quote", at: daysAgo(n), status, ...mine });
const order = (n: number, status: Extract<StageEvent, { kind: "order" }>["status"], deliveredAt: string | null = null): StageEvent => ({
  kind: "order", at: daysAgo(n), status, deliveredAt, ...mine,
});

describe("clientStage: one stage worked out from what already happened (CON-88)", () => {
  it("is Inactif with nothing at all", () => {
    expect(clientStage(client, [], today)).toBe("inactive");
  });

  it("is Nouveau contact on an open request with no quote yet", () => {
    expect(clientStage(client, [request(2)], today)).toBe("new");
    expect(clientStage(client, [request(2, "waiting")], today)).toBe("new");
  });

  it("does not count a lost or spam request", () => {
    expect(clientStage(client, [request(2, "lost")], today)).toBe("inactive");
    expect(clientStage(client, [request(2, "spam")], today)).toBe("inactive");
  });

  it("is Devis envoyé while a sent quote waits for an answer", () => {
    expect(clientStage(client, [request(5, "quoted"), quote(3)], today)).toBe("quoted");
  });

  it("does not count a draft, declined or superseded quote as open", () => {
    for (const s of ["draft", "declined", "superseded"] as const) expect(clientStage(client, [quote(3, s)], today), s).toBe("inactive");
  });

  it("is À relancer when the quote has waited 14 days exactly, Devis envoyé the day before", () => {
    expect(QUOTE_CHASE_DAYS).toBe(14);
    expect(clientStage(client, [quote(13)], today)).toBe("quoted");
    expect(clientStage(client, [quote(14)], today)).toBe("follow-up");
  });

  it("is En commande while an order is being made or waits for delivery", () => {
    for (const s of ["confirmed", "in_production", "ready", "out_for_delivery", "on_hold"] as const) {
      expect(clientStage(client, [order(5, s)], today), s).toBe("ordered");
    }
  });

  it("puts En commande first when there is both an open quote and an order, even a quote left 20 days", () => {
    expect(clientStage(client, [quote(20), order(3, "in_production")], today)).toBe("ordered");
  });

  it("is Livré for 60 days after the delivery, then Inactif", () => {
    expect(DELIVERED_DAYS).toBe(60);
    expect(clientStage(client, [order(90, "delivered", daysAgo(60))], today)).toBe("delivered");
    expect(clientStage(client, [order(90, "done", daysAgo(10))], today)).toBe("delivered");
    expect(clientStage(client, [order(90, "delivered", daysAgo(61))], today)).toBe("inactive");
  });

  it("is À relancer six months after the last delivery", () => {
    expect(clientStage(client, [order(400, "delivered", "2026-06-09T09:00:00Z")], today)).toBe("follow-up");
    expect(clientStage(client, [order(400, "delivered", "2026-06-10T09:00:00Z")], today)).toBe("inactive");
  });

  it("reads the last delivery, not the first", () => {
    expect(clientStage(client, [order(400, "delivered", daysAgo(300)), order(40, "delivered", daysAgo(20))], today)).toBe("delivered");
  });

  it("uses the order date when a delivered order has no delivery date", () => {
    expect(clientStage(client, [order(5, "delivered")], today)).toBe("delivered");
  });

  it("ignores a cancelled order", () => {
    expect(clientStage(client, [order(5, "cancelled")], today)).toBe("inactive");
  });

  it("puts a fresh request above an older delivery: the client is asking again", () => {
    expect(clientStage(client, [order(40, "delivered", daysAgo(30)), request(1)], today)).toBe("new");
  });

  it("matches a web order by phone only when it has no client id, whatever way the phone is written", () => {
    const web: StageEvent = { kind: "order", at: daysAgo(2), status: "in_production", deliveredAt: null, clientId: null, phone: "06 12 34 56 78" };
    expect(clientStage(client, [web], today)).toBe("ordered");
    expect(clientStage({ id: "c1", phone: null }, [web], today)).toBe("inactive");
    expect(clientStage(client, [{ ...web, phone: "0699999999" }], today)).toBe("inactive");
    // a row tied to another client is never pulled in by a shared phone
    expect(clientStage(client, [{ ...web, clientId: "c2", phone: "+212612345678" }], today)).toBe("inactive");
  });

  it("ignores a web order with no usable phone", () => {
    expect(clientStage(client, [{ kind: "order", at: daysAgo(2), status: "new", deliveredAt: null, clientId: null, phone: "n/a" }], today)).toBe("inactive");
  });

  it("names every stage in fr and en, in board order", () => {
    expect(STAGES).toEqual(["new", "quoted", "ordered", "delivered", "follow-up", "inactive"]);
    for (const s of STAGES) {
      expect(STAGE_LABEL[s].fr.length, s).toBeGreaterThan(0);
      expect(STAGE_LABEL[s].en.length, s).toBeGreaterThan(0);
    }
    expect(STAGE_LABEL["follow-up"].fr).toBe("À relancer");
  });
});
