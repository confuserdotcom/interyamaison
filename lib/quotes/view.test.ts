import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { type QuoteRow, groupQuotes, legacyQuotesQuery, quoteTotals, quotesView, selectQuotes, toQuoteItem } from "./view";

const TODAY = "2026-12-16";
const A = "3f0c7a52-0000-4000-8000-000000000001", B = "3f0c7a52-0000-4000-8000-000000000002";
const row = (r: Partial<QuoteRow> = {}): QuoteRow => ({
  id: "q1", number: "DV-2026-0001", status: "sent", total_c: 100_000, valid_until: "2027-01-10", sent_at: null, created_at: "2026-12-10T10:00:00Z",
  client_id: A, client_name: "Salma Berrada", client_phone: "+212661234567", client_email: "salma@example.com", ...r,
});
const item = (r: Partial<QuoteRow> = {}) => toQuoteItem(row(r), TODAY);
const q = (s: string) => parseView(quotesView, new URLSearchParams(s));

describe("one quote, one state", () => {
  it("follows the stored status", () => {
    expect(item({ status: "draft" }).state).toBe("draft");
    expect(item().state).toBe("sent");
    expect(item({ status: "accepted" }).state).toBe("accepted");
    expect(item({ status: "declined" }).state).toBe("refused");
    expect(item({ status: "superseded" }).state).toBe("replaced");
  });
  it("a sent quote past its date has expired; its last day still counts", () => {
    expect(item({ valid_until: "2026-12-15" }).state).toBe("expired");
    expect(item({ valid_until: TODAY }).state).toBe("sent");
    expect(item({ valid_until: null }).state).toBe("sent");
  });
  it("only a sent quote expires: a draft or an answered one keeps its state", () => {
    expect(item({ status: "draft", valid_until: "2026-01-01" }).state).toBe("draft");
    expect(item({ status: "accepted", valid_until: "2026-01-01" }).state).toBe("accepted");
    expect(item({ status: "declined", valid_until: "2026-01-01" }).state).toBe("refused");
  });
  it("its age counts from the day it was sent, or made", () => {
    expect(item({ sent_at: "2026-12-12T09:00:00Z" }).since).toBe("2026-12-12T09:00:00Z");
    expect(item().since).toBe("2026-12-10T10:00:00Z");
  });
});

describe("filter, sort, group", () => {
  const items = [
    item(),
    item({ id: "q2", number: "DV-2026-0002", total_c: 300_000, status: "draft", created_at: "2026-12-11T10:00:00Z", client_id: B, client_name: "Hôtel Atlas", client_phone: null, client_email: null }),
    item({ id: "q3", number: "DV-2026-0003", total_c: 50_000, status: "superseded", created_at: "2026-12-09T10:00:00Z" }),
  ];
  const ids = (s: string) => selectQuotes(items, q(s)).map((i) => i.id);
  it("newest first by default, or by amount", () => {
    expect(ids("")).toEqual(["q2", "q1", "q3"]);
    expect(ids("sort=created")).toEqual(["q3", "q1", "q2"]);
    expect(ids("sort=-total")).toEqual(["q2", "q1", "q3"]);
    expect(ids("sort=total")).toEqual(["q3", "q1", "q2"]);
  });
  it("filters by state and client", () => {
    expect(ids("f=state:draft,state:sent")).toEqual(["q2", "q1"]);
    expect(ids(`f=client:${A}`)).toEqual(["q1", "q3"]);
  });
  it("finds by number, name, e-mail, or a phone typed any way", () => {
    expect(ids("q=dv-2026-0002")).toEqual(["q2"]);
    expect(ids("q=hotel")).toEqual(["q2"]);
    expect(ids("q=salma@")).toEqual(["q1", "q3"]);
    expect(ids("q=06 61 23 45")).toEqual(["q1", "q3"]);
    // the end of a quote's number is not a phone
    expect(ids("q=0002")).toEqual(["q2"]);
  });
  it("sections by state in a fixed order, each with its count and total", () => {
    expect(q("").group).toBe("state");
    expect(groupQuotes(selectQuotes(items, q("")), "state").map((s) => [s.key, s.rows.length, s.totalC])).toEqual([["draft", 1, 300_000], ["sent", 1, 100_000], ["replaced", 1, 50_000]]);
  });
  it("a client's total leaves out replaced versions, or one job would count twice", () => {
    expect(groupQuotes(items, "client").map((s) => [s.label, s.rows.length, s.totalC])).toEqual([["Salma Berrada", 2, 100_000], ["Hôtel Atlas", 1, 300_000]]);
  });
  it("no group is one block; the summary counts those still waiting", () => {
    expect(groupQuotes(items, null)).toHaveLength(1);
    expect(quoteTotals(items)).toEqual({ count: 3, open: 2 });
    expect(quoteTotals([item({ valid_until: "2026-12-01" })])).toEqual({ count: 1, open: 1 });
  });
});

describe("links from before the views", () => {
  const old = (sp: Record<string, string>) => {
    const s = legacyQuotesQuery(sp);
    return s === null ? null : { f: q(s).f, q: q(s).q };
  };
  it("each tab becomes the states it held", () => {
    expect(old({ tab: "open" })).toEqual({ f: { state: ["draft", "expired", "sent"] }, q: "" });
    expect(old({ tab: "accepted" })).toEqual({ f: { state: ["accepted"] }, q: "" });
    expect(old({ tab: "closed" })).toEqual({ f: { state: ["refused", "replaced"] }, q: "" });
  });
  it("an unknown tab, or a page number alone, was the open tab", () => {
    expect(old({ tab: "x" })?.f).toEqual({ state: ["draft", "expired", "sent"] });
    expect(old({ page: "2" })?.f).toEqual({ state: ["draft", "expired", "sent"] });
  });
  it("a search looked through every tab, so only the search is kept", () => {
    expect(old({ tab: "closed", q: "Salma" })).toEqual({ f: {}, q: "Salma" });
  });
  it("leaves today's addresses alone", () => {
    expect(old({})).toBeNull();
    expect(old({ q: "Salma", f: "state:sent" })).toBeNull();
  });
});
