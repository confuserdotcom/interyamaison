import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { type AtelierRow, type WebRow, fromAtelier, fromWeb } from "./list";
import { clientKey, groupOrders, legacyOrdersQuery, orderTotals, ordersView, promisedOf, selectOrders, toItem } from "./view";

const TODAY = "2026-12-16"; // a Wednesday
const at = (o: Partial<AtelierRow> = {}): AtelierRow => ({
  id: "a1", number: "C-2026-0001", status: "in_production", left_c: 0, held_c: 0, due_on: null,
  created_at: "2026-12-01T10:00:00Z", client_name: "Salma Berrada", client_phone: "+212 661-234567", ...o,
});
const web = (o: Partial<WebRow> = {}): WebRow => ({
  ref: "W-ABC", status: "confirmed", payment_status: "unpaid", payment_method: "cod", total_c: 120000, paid_c: 0,
  created_at: "2026-12-02T10:00:00Z", customer_name: "Youssef Amrani", phone: "0662000000", city: "Oujda", has_estimate: false, ...o,
});
const A = (o: Partial<AtelierRow> = {}) => toItem(fromAtelier(at(o)), TODAY);
const W = (o: Partial<WebRow> = {}) => toItem(fromWeb(web(o)), TODAY);
const q = (s: string) => parseView(ordersView, new URLSearchParams(s));

describe("one order, one stage (CON-133)", () => {
  it("puts every atelier status on exactly one stage", () => {
    expect(A({ status: "confirmed" }).stage).toBe("open");
    expect(A({ status: "on_hold" }).stage).toBe("open");
    expect(A({ status: "out_for_delivery" }).stage).toBe("open");
    expect(A({ status: "delivered" }).stage).toBe("delivered");
    expect(A({ status: "done" }).stage).toBe("delivered");
    expect(A({ status: "cancelled" }).stage).toBe("cancelled");
  });
  it("a new web order is to confirm; the rest follow their status", () => {
    expect(W({ status: "new" }).stage).toBe("confirm");
    expect(W({ status: "ready" }).stage).toBe("open");
    expect(W({ status: "delivered" }).stage).toBe("delivered");
    expect(W({ status: "cancelled" }).stage).toBe("cancelled");
  });
});

describe("money left, in centimes", () => {
  it("reads atelier centimes and web dirhams on one scale", () => {
    expect(A({ left_c: 45_000 }).leftC).toBe(45_000);
    expect(W({ total_c: 120000, paid_c: 20000, payment_status: "deposit_paid" }).leftC).toBe(100_000);
  });
  it("a cancelled or fully paid order has nothing left", () => {
    expect(A({ status: "cancelled", left_c: 9_900 }).leftC).toBe(0);
    expect(W({ payment_status: "paid", paid_c: 120000 }).leftC).toBe(0);
    expect(W({ status: "cancelled" }).leftC).toBe(0);
  });
  it("is paid, due, or neither when cancelled; money with the courier is not paid yet", () => {
    expect(A().pay).toBe("paid");
    expect(A({ left_c: 100 }).pay).toBe("due");
    expect(A({ held_c: 100 }).pay).toBe("due");
    expect(A({ status: "cancelled" }).pay).toBeNull();
    expect(W().pay).toBe("due");
    expect(W({ payment_status: "paid", paid_c: 120000 }).pay).toBe("paid");
  });
});

describe("promised date", () => {
  it("sorts a date into overdue, this week, next week, later", () => {
    expect(promisedOf("2026-12-15", "open", TODAY)).toBe("overdue");
    expect(promisedOf("2026-12-16", "open", TODAY)).toBe("week");
    expect(promisedOf("2026-12-20", "open", TODAY)).toBe("week"); // Sunday ends the week
    expect(promisedOf("2026-12-21", "open", TODAY)).toBe("next");
    expect(promisedOf("2026-12-27", "open", TODAY)).toBe("next");
    expect(promisedOf("2026-12-28", "open", TODAY)).toBe("later");
    expect(promisedOf(null, "open", TODAY)).toBe("none");
  });
  it("a delivered or cancelled order is never late: its date is just past", () => {
    expect(promisedOf("2026-12-01", "delivered", TODAY)).toBe("past");
    expect(promisedOf("2026-12-01", "cancelled", TODAY)).toBe("past");
  });
  it("on a Sunday, this week is that day only", () => {
    expect(promisedOf("2026-12-20", "open", "2026-12-20")).toBe("week");
    expect(promisedOf("2026-12-21", "open", "2026-12-20")).toBe("next");
  });
});

describe("client key", () => {
  it("is the phone when there is one, so spellings of a name meet", () => {
    expect(clientKey("Salma", "+212 661-234567")).toBe("p-661234567");
    expect(clientKey("salma b.", "0661234567")).toBe("p-661234567");
  });
  it("falls back to the name, as a safe slug", () => {
    expect(clientKey("Hôtel Al Manar, Oujda", null)).toBe("n-hotel-al-manar-oujda");
    expect(clientKey("", "")).toBe("none");
  });
  it("always passes the view's filter schema", () => {
    for (const k of [A().clientKey, W().clientKey, clientKey("é:,x", null)]) {
      expect(q(`f=client:${k}`).f.client).toEqual([k]);
    }
  });
});

describe("filter, search and sort", () => {
  const items = [
    A({ id: "a1", number: "C-2026-0001", left_c: 50_000, due_on: "2026-12-14", created_at: "2026-12-01T10:00:00Z" }),
    A({ id: "a2", number: "C-2026-0002", status: "delivered", created_at: "2026-12-03T10:00:00Z", client_name: "Karim", client_phone: null }),
    W({ ref: "W-NEW", status: "new", created_at: "2026-12-05T10:00:00Z" }),
    W({ ref: "W-OLD", status: "cancelled", created_at: "2026-11-01T10:00:00Z", city: "Berkane" }),
  ];
  const ids = (s: string) => selectOrders(items, q(s)).map((i) => i.number);

  it("shows everything newest first by default", () => {
    expect(ids("")).toEqual(["W-NEW", "C-2026-0002", "C-2026-0001", "W-OLD"]);
  });
  it("one field twice means either value; two fields mean both", () => {
    expect(ids("f=stage:open,stage:confirm")).toEqual(["W-NEW", "C-2026-0001"]);
    expect(ids("f=stage:open,stage:confirm,source:site")).toEqual(["W-NEW"]);
    expect(ids("f=pay:due")).toEqual(["W-NEW", "C-2026-0001"]);
    expect(ids("f=promised:overdue")).toEqual(["C-2026-0001"]);
  });
  it("searches number, client, phone and city, without accents or case", () => {
    expect(ids("q=karim")).toEqual(["C-2026-0002"]);
    expect(ids("q=berkane")).toEqual(["W-OLD"]);
    expect(ids("q=0001")).toEqual(["C-2026-0001"]);
    expect(ids("q=0661 234")).toEqual(["C-2026-0001"]);
    expect(ids("q=sálma")).toEqual(["C-2026-0001"]);
  });
  it("sorts by amount left and by promised date, empty dates last either way", () => {
    expect(ids("sort=-left")[0]).toBe("W-NEW"); // 1 200 MAD beats 500 MAD
    expect(ids("sort=due")[0]).toBe("C-2026-0001");
    expect(ids("sort=-due")[0]).toBe("C-2026-0001");
  });
});

describe("groups and insights", () => {
  const items = [
    A({ id: "a1", left_c: 10_000, due_on: "2026-12-10" }),
    A({ id: "a2", left_c: 5_000 }),
    W({ ref: "W-1", status: "new" }),
    A({ id: "a3", status: "delivered", left_c: 0 }),
  ];
  it("groups by stage in the stage order, empty stages left out, with count and money left", () => {
    const g = groupOrders(items, "stage");
    expect(g.map((s) => [s.key, s.rows.length, s.leftC])).toEqual([
      ["confirm", 1, 120_000],
      ["open", 2, 15_000],
      ["delivered", 1, 0],
    ]);
  });
  it("groups by client under the first name seen", () => {
    const g = groupOrders(items, "client");
    expect(g[0]).toMatchObject({ key: "p-661234567", label: "Salma Berrada" });
    expect(g.map((s) => s.rows.length)).toEqual([3, 1]);
  });
  it("no group is one section", () => {
    expect(groupOrders(items, null)).toHaveLength(1);
  });
  it("totals what is shown", () => {
    expect(orderTotals(items)).toEqual({ count: 4, leftC: 135_000, overdue: 1 });
  });
});

describe("old links (stage tabs and source chips)", () => {
  it("turn into the same filters", () => {
    expect(legacyOrdersQuery({ stage: "confirm" })).toBe("f=stage%3Aconfirm");
    expect(legacyOrdersQuery({ tab: "unpaid" })).toBe("f=pay%3Adue");
    expect(legacyOrdersQuery({ source: "site", stage: "delivered" })).toBe("f=source%3Asite%2Cstage%3Adelivered");
    expect(legacyOrdersQuery({ source: "site" })).toBe("f=source%3Asite%2Cstage%3Aopen");
    expect(legacyOrdersQuery({ source: "atelier", q: "Salma" })).toBe("q=Salma&f=source%3Aatelier%2Cstage%3Aopen");
  });
  it("leave new links alone", () => {
    expect(legacyOrdersQuery({ f: "stage:open" })).toBeNull();
    expect(legacyOrdersQuery({})).toBeNull();
    expect(legacyOrdersQuery({ q: "x" })).toBeNull();
  });
});
