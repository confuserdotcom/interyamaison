import { describe, expect, it } from "vitest";
import { type ClientFacts, clientNext, rankSections } from "./next";

const today = new Date("2026-12-10T10:00:00Z");
const daysAgo = (n: number) => new Date(today.getTime() - n * 86_400_000).toISOString();
const empty: ClientFacts = { blocked: false, requests: [], quotes: [], orders: [], upcomingVisits: 0 };
const order = (o: Partial<ClientFacts["orders"][number]>): ClientFacts["orders"][number] => ({
  kind: "atelier", number: "C-2026-0001", href: "/admin/orders/C-2026-0001", status: "in_production", left: false, at: daysAgo(3), ...o,
});

describe("clientNext: the one thing to do for this client", () => {
  it("a new client with nothing yet: start a quote", () => {
    expect(clientNext(empty, today)).toEqual({ kind: "new-quote" });
  });

  it("a blocked client gets no main action", () => {
    expect(clientNext({ ...empty, blocked: true, requests: [{ number: "D-1", status: "new", at: daysAgo(0) }] }, today)).toBeNull();
  });

  it("an unanswered request comes before everything else", () => {
    const f: ClientFacts = {
      ...empty,
      requests: [{ number: "D-2026-0009", status: "new", at: daysAgo(0) }],
      quotes: [{ number: "Q-1", status: "draft", at: daysAgo(1) }],
      orders: [order({ kind: "web", number: "W-1", href: "/admin/commandes/W-1", status: "new" })],
    };
    expect(clientNext(f, today)).toEqual({ kind: "reply", number: "D-2026-0009", href: "/admin/requests/D-2026-0009" });
  });

  it("then a web order to confirm", () => {
    const f: ClientFacts = { ...empty, orders: [order({ kind: "web", number: "W-7", href: "/admin/commandes/W-7", status: "new" })] };
    expect(clientNext(f, today)).toEqual({ kind: "confirm", number: "W-7", href: "/admin/commandes/W-7" });
  });

  it("then a draft quote to finish, the newest one", () => {
    const f: ClientFacts = { ...empty, quotes: [{ number: "Q-old", status: "draft", at: daysAgo(9) }, { number: "Q-new", status: "draft", at: daysAgo(1) }] };
    expect(clientNext(f, today)).toEqual({ kind: "finish-quote", number: "Q-new", href: "/admin/quotes/Q-new" });
  });

  it("then money owed on a delivered order", () => {
    const f: ClientFacts = {
      ...empty,
      orders: [order({ status: "delivered", left: true, number: "C-9", href: "/admin/orders/C-9" }), order({ status: "in_production", left: true })],
    };
    expect(clientNext(f, today)).toEqual({ kind: "collect", number: "C-9", href: "/admin/orders/C-9" });
  });

  it("a sent quote is chased only once it has waited 14 days", () => {
    const fresh: ClientFacts = { ...empty, quotes: [{ number: "Q-5", status: "sent", at: daysAgo(13) }] };
    expect(clientNext(fresh, today)).toEqual({ kind: "new-quote" });
    const old: ClientFacts = { ...empty, quotes: [{ number: "Q-5", status: "sent", at: daysAgo(14) }] };
    expect(clientNext(old, today)).toEqual({ kind: "chase", number: "Q-5", href: "/admin/quotes/Q-5" });
  });

  it("an order being made: open it", () => {
    const f: ClientFacts = { ...empty, orders: [order({ status: "delivered", at: daysAgo(90) }), order({ number: "C-3", href: "/admin/orders/C-3", status: "ready" })] };
    expect(clientNext(f, today)).toEqual({ kind: "follow", number: "C-3", href: "/admin/orders/C-3" });
  });

  it("cancelled and finished work leaves the new quote", () => {
    const f: ClientFacts = { ...empty, orders: [order({ status: "cancelled", left: true }), order({ status: "done" })], quotes: [{ number: "Q", status: "declined", at: daysAgo(40) }] };
    expect(clientNext(f, today)).toEqual({ kind: "new-quote" });
  });
});

describe("rankSections: live work first, empty sections last", () => {
  it("with nothing, the default order, all empty", () => {
    expect(rankSections(empty, null)).toEqual([
      { key: "orders", live: false, empty: true },
      { key: "quotes", live: false, empty: true },
      { key: "requests", live: false, empty: true },
      { key: "visits", live: false, empty: true },
    ]);
  });

  it("the section holding the main action leads, then other live ones, then history, then empty", () => {
    const f: ClientFacts = {
      ...empty,
      requests: [{ number: "D-1", status: "new", at: daysAgo(0) }],
      quotes: [{ number: "Q-1", status: "accepted", at: daysAgo(30) }],
      orders: [order({ status: "in_production" })],
    };
    expect(rankSections(f, clientNext(f, today)).map((s) => s.key)).toEqual(["requests", "orders", "quotes", "visits"]);
  });

  it("a planned visit is live", () => {
    const f: ClientFacts = { ...empty, upcomingVisits: 1, quotes: [{ number: "Q", status: "declined", at: daysAgo(3) }] };
    expect(rankSections(f, null)).toEqual([
      { key: "visits", live: true, empty: false },
      { key: "quotes", live: false, empty: false },
      { key: "orders", live: false, empty: true },
      { key: "requests", live: false, empty: true },
    ]);
  });

  it("money left on a delivered order keeps the orders live", () => {
    const f: ClientFacts = { ...empty, orders: [order({ status: "delivered", left: true })] };
    expect(rankSections(f, null)[0]).toEqual({ key: "orders", live: true, empty: false });
  });
});
