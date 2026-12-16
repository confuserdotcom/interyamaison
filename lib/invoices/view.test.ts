import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { type InvoiceRow, groupInvoices, invoiceTotals, invoicesView, legacyInvoicesQuery, selectInvoices, shownMonth, toInvoiceItems } from "./view";

const CLIENT = "3f0c7a52-0000-4000-8000-000000000001", OTHER = "3f0c7a52-0000-4000-8000-000000000002";
const order = (o: Partial<NonNullable<InvoiceRow["order"]>> = {}) => ({
  number: "C-2026-0001", status: "confirmed", client_id: CLIENT, client_name: "Salma Berrada", client_phone: "+212661234567", paid_c: 0, held_c: 0, left_c: 255_000, ...o,
});
const row = (r: Partial<InvoiceRow> = {}): InvoiceRow => ({
  id: "i1", number: "F-2026-0001", kind: "invoice", issued_on: "2026-12-10", created_at: "2026-12-10T10:00:00Z",
  buyer: { name: "Salma Berrada" }, ttc_c: 255_000, credits: null, payment_id: null, order: order(), payment: null, ...r,
});
const one = (r: Partial<InvoiceRow> = {}) => toInvoiceItems([row(r)])[0];
const q = (s: string) => parseView(invoicesView, new URLSearchParams(s));

describe("an invoice for the whole order: the ledger says what is paid", () => {
  it("is unpaid, partly paid or paid by the money received on the order", () => {
    expect(one()).toMatchObject({ state: "unpaid", dueC: 255_000, note: null });
    expect(one({ order: order({ paid_c: 127_500, left_c: 127_500 }) })).toMatchObject({ state: "partial", dueC: 127_500 });
    expect(one({ order: order({ paid_c: 255_000, left_c: 0 }) })).toMatchObject({ state: "paid", dueC: 0 });
  });
  it("money a courier holds is not received, and is not asked of the client again", () => {
    expect(one({ order: order({ held_c: 255_000, left_c: 0 }) })).toMatchObject({ state: "unpaid", dueC: 0, note: "courier" });
    expect(one({ order: order({ paid_c: 100_000, held_c: 55_000, left_c: 100_000 }) })).toMatchObject({ state: "partial", dueC: 100_000, note: "courier" });
  });
  it("a cancelled order owes nothing, as in Orders, but its invoice still needs a credit note", () => {
    expect(one({ order: order({ status: "cancelled", paid_c: 100_000, left_c: 155_000 }) })).toMatchObject({ state: "partial", dueC: 0, note: "order-cancelled" });
  });
  it("after a price change, never asks more than the order or the invoice still owes", () => {
    // lowered to 2 000 and paid: the invoice of 2 550 is not fully paid, yet nothing is left to collect
    expect(one({ order: order({ paid_c: 200_000, left_c: 0 }) })).toMatchObject({ state: "partial", dueC: 0, note: "price-changed" });
    // raised to 3 000: the extra 450 is on the order, not on this invoice
    expect(one({ order: order({ paid_c: 255_000, left_c: 45_000 }) })).toMatchObject({ state: "paid", dueC: 0 });
    expect(one({ order: order({ left_c: 300_000 }) })).toMatchObject({ state: "unpaid", dueC: 255_000, note: "price-changed" });
  });
});

describe("an invoice for one payment", () => {
  const pay = { payment_id: "p1", ttc_c: 127_500 };
  it("is paid: it was made from money received, whatever the order still owes", () => {
    expect(one({ ...pay, payment: { voided_at: null }, order: order({ paid_c: 127_500, left_c: 127_500 }) })).toMatchObject({ state: "paid", dueC: 0, note: null });
  });
  it("is unpaid again when that payment was voided", () => {
    expect(one({ ...pay, payment: { voided_at: "2026-12-11T10:00:00Z" } })).toMatchObject({ state: "unpaid", dueC: 127_500, note: "payment-voided" });
  });
});

describe("credit notes", () => {
  const rows = [
    row({ order: order({ paid_c: 100_000, left_c: 155_000 }) }),
    row({ id: "a1", number: "AV-2026-0001", kind: "credit", credits: "i1", created_at: "2026-12-11T10:00:00Z" }),
  ];
  const items = toInvoiceItems(rows);
  it("cancel their invoice; neither is owed", () => {
    expect(items[0]).toMatchObject({ state: "cancelled", dueC: 0, link: "AV-2026-0001" });
    expect(items[1]).toMatchObject({ state: "credit", dueC: 0, link: "F-2026-0001" });
  });
  it("a new invoice for the same order is owed once", () => {
    const all = toInvoiceItems([...rows, row({ id: "i2", number: "F-2026-0002" })]);
    expect(all.reduce((n, i) => n + i.dueC, 0)).toBe(255_000);
  });
});

describe("someone who may not read the order", () => {
  it("still sees the invoice, its money marked unknown rather than guessed", () => {
    expect(one({ order: null })).toMatchObject({ state: "unknown", dueC: 0, order: null, buyer: "Salma Berrada" });
    expect(one({ payment_id: "p1", payment: null })).toMatchObject({ state: "unknown", dueC: 0 });
    expect(one({ order: null, payment_id: "p1", payment: { voided_at: "2026-12-11T10:00:00Z" } }).state).toBe("unknown");
  });
  it("what needs no order is still known: a received payment, a credit note, a cancelled invoice", () => {
    expect(one({ order: null, payment_id: "p1", payment: { voided_at: null } }).state).toBe("paid");
    expect(toInvoiceItems([row({ order: null }), row({ id: "a1", kind: "credit", credits: "i1", order: null })]).map((i) => i.state)).toEqual(["cancelled", "credit"]);
  });
});

describe("filter, sort, group", () => {
  const items = toInvoiceItems([
    row({ order: order({ paid_c: 200_000, left_c: 55_000 }) }),
    row({ id: "i2", number: "F-2026-0002", issued_on: "2026-11-30", buyer: { name: "Hôtel Atlas SARL", ice: "001234567000089" }, order: order({ number: "C-2026-0002", client_id: OTHER, client_name: "Karim", client_phone: "+212536681234" }) }),
    row({ id: "i3", number: "F-2026-0003", issued_on: "2026-12-12", order: order({ number: "C-2026-0003", paid_c: 255_000, left_c: 0 }) }),
  ]);
  const ids = (s: string) => selectInvoices(items, q(s)).map((i) => i.id);
  it("newest first by default, or by amount due", () => {
    expect(ids("")).toEqual(["i3", "i1", "i2"]);
    expect(ids("sort=issued")).toEqual(["i2", "i1", "i3"]);
    expect(ids("sort=-due")).toEqual(["i2", "i1", "i3"]);
    expect(ids("sort=due")).toEqual(["i3", "i1", "i2"]);
  });
  it("filters by state, month and client", () => {
    expect(ids("f=state:unpaid,state:partial")).toEqual(["i1", "i2"]);
    expect(ids("f=month:2026-11")).toEqual(["i2"]);
    expect(ids(`f=client:${CLIENT}`)).toEqual(["i3", "i1"]);
    expect(q("f=month:2026-13,client:salma").f).toEqual({});
  });
  it("finds by invoice, order, buyer as printed, client or ICE, accents aside", () => {
    expect(ids("q=hotel")).toEqual(["i2"]);
    expect(ids("q=karim")).toEqual(["i2"]);
    expect(ids("q=c-2026-0002")).toEqual(["i2"]);
    expect(ids("q=001234567000089")).toEqual(["i2"]);
    expect(ids("q=f-2026-0003")).toEqual(["i3"]);
    // the client's phone, typed the local way, finds their invoices (CON-174 review)
    expect(ids("q=0536 68 12")).toEqual(["i2"]);
    expect(ids("q=0002")).toEqual(["i2"]);
  });
  it("sections by state in a fixed order, with the total due of each", () => {
    expect(q("").group).toBe("state");
    expect(groupInvoices(items, "state").map((s) => [s.key, s.rows.length, s.dueC])).toEqual([["unpaid", 1, 255_000], ["partial", 1, 55_000], ["paid", 1, 0]]);
  });
  it("sections by month, newest first whatever the sort", () => {
    expect(groupInvoices(selectInvoices(items, q("sort=issued")), "month").map((s) => [s.key, s.dueC])).toEqual([["2026-12", 55_000], ["2026-11", 255_000]]);
  });
  it("sections by client carry the client's name; no group is one block", () => {
    expect(groupInvoices(items, "client").map((s) => s.label)).toEqual(["Salma Berrada", "Karim"]);
    expect(groupInvoices(items, null)).toMatchObject([{ key: "all", dueC: 310_000 }]);
  });
  it("the summary counts invoices and credit notes apart", () => {
    const all = toInvoiceItems([row(), row({ id: "a1", kind: "credit", credits: "i1" }), row({ id: "i2", order: null })]);
    expect(invoiceTotals(all)).toEqual({ invoices: 2, credits: 1, unknown: 1, dueC: 0 });
  });
});

describe("the accounting month shown above the list", () => {
  it("is the month filtered, the newest of several, else this month", () => {
    expect(shownMonth(q("f=month:2026-10"), "2026-12")).toBe("2026-10");
    expect(shownMonth(q("f=month:2026-11,month:2026-10"), "2026-12")).toBe("2026-11");
    expect(shownMonth(q(""), "2026-12")).toBe("2026-12");
  });
});

describe("links from before the views", () => {
  const old = (sp: Record<string, string>) => {
    const s = legacyInvoicesQuery(sp, "2026-12");
    return s === null ? null : q(s).f;
  };
  it("?mois= and ?type= become filters", () => {
    expect(old({ mois: "2026-10" })).toEqual({ month: ["2026-10"] });
    expect(old({ mois: "2026-10", type: "avoir" })).toEqual({ month: ["2026-10"], state: ["credit"] });
    expect(old({ type: "facture" })).toEqual({ month: ["2026-12"], state: ["cancelled", "paid", "partial", "unknown", "unpaid"] });
  });
  it("a bad month meant this month, a bad type meant both", () => {
    expect(old({ mois: "2026-13" })).toEqual({ month: ["2026-12"] });
    expect(old({ mois: "2026-10", type: "x" })).toEqual({ month: ["2026-10"] });
  });
  it("leaves today's addresses alone", () => {
    expect(old({})).toBeNull();
    expect(old({ f: "state:paid", lang: "en" })).toBeNull();
  });
});
