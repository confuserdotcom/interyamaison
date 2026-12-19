import { describe, expect, it } from "vitest";
import { parseView } from "@/lib/admin/views/query";
import { groupInbox, type InboxEntry, inboxTotals, inboxView, legacyInboxQuery, selectInbox } from "./view";

const row = (key: string, day: number, p: Partial<InboxEntry> = {}): InboxEntry => ({
  key, kind: "request", ref: key, who: key, phone: null, summary: null, at: `2026-12-${String(day).padStart(2, "0")}T10:00:00Z`, status: "new", late: false,
  href: `/x/${key}`, tags: [], state: "todo", channel: "contact", follower: "none", text: [key], ...p,
});
const all = [
  row("fresh", 10, { channel: "configurator", phone: "+212661234567" }),
  row("late-a", 8, { late: true, follower: "me" }),
  row("late-b", 2, { late: true, kind: "lead", channel: "lead", status: "open", follower: null, text: ["Salma", "un miroir rond"] }),
  row("quoted", 9, { status: "quoted", state: "doing", channel: "pro" }),
  row("web", 7, { kind: "shop", channel: "shop", status: "new", follower: null }),
  row("won", 5, { status: "won", state: "done" }),
  row("junk", 11, { status: "spam", state: "spam" }),
];
const q = (s: string) => parseView(inboxView, new URLSearchParams(s));
const keys = (s: string) => selectInbox(all, q(s)).map((i) => i.key);

describe("the Inbox's filters", () => {
  it("shows everything but spam, newest first", () => {
    expect(keys("")).toEqual(["fresh", "quoted", "late-a", "web", "won", "late-b"]);
    expect(keys("f=state:spam")).toEqual(["junk"]);
  });
  it("filters by state and by channel", () => {
    expect(keys("f=state:todo")).toEqual(["fresh", "late-a", "web", "late-b"]);
    expect(keys("f=channel:lead,channel:shop")).toEqual(["web", "late-b"]);
    expect(keys("f=state:doing,channel:pro")).toEqual(["quoted"]);
  });
  it("a request status never means another kind's: a new web order is not a new request", () => {
    expect(keys("f=status:new")).toEqual(["fresh", "late-a"]);
  });
  it("finds what I follow and what nobody does, among requests", () => {
    expect(keys("f=who:me")).toEqual(["late-a"]);
    expect(keys("f=who:none")).toEqual(["fresh", "quoted", "won"]);
  });
  it("searches every text and the phone, but leaves spam out", () => {
    expect(keys("q=miroir")).toEqual(["late-b"]);
    expect(keys("q=0661 23")).toEqual(["fresh"]);
    expect(keys("q=junk")).toEqual([]);
  });
});

describe("the Inbox's order and sections", () => {
  it("sorts by age, or by wait: late first, the longest-waiting on top", () => {
    expect(keys("sort=at")[0]).toBe("late-b");
    expect(keys("sort=-wait")).toEqual(["late-b", "late-a", "fresh", "quoted", "web", "won"]);
  });
  it("does not shuffle the rows it was given", () => {
    const before = all.map((i) => i.key);
    keys("sort=at");
    expect(all.map((i) => i.key)).toEqual(before);
  });
  it("groups by state by default, with each section's count and how many are late", () => {
    const g = groupInbox(selectInbox(all, q("")), q("").group);
    expect(g.map((s) => [s.key, s.rows.length, s.late])).toEqual([["todo", 4, 2], ["doing", 1, 0], ["done", 1, 0]]);
  });
  it("groups by channel in the channels' order, or not at all", () => {
    expect(groupInbox(selectInbox(all, q("")), "channel").map((s) => s.key)).toEqual(["configurator", "contact", "pro", "lead", "shop"]);
    expect(groupInbox(all, null)).toHaveLength(1);
  });
  it("counts what waits over the whole inbox", () => {
    expect(inboxTotals(all)).toEqual({ todo: 4, unanswered: 2 });
  });
});

describe("old inbox links", () => {
  const f = (sp: Record<string, string>) => {
    const r = legacyInboxQuery(sp);
    return r === null ? null : parseView(inboxView, new URLSearchParams(r)).f;
  };
  it("keep their tab; no tab was À traiter", () => {
    expect(f({ kind: "lead" })).toEqual({ state: ["todo"], channel: ["lead"] });
    expect(f({ tab: "all", kind: "lead" })).toEqual({ channel: ["lead"] });
    expect(f({ tab: "doing" })).toEqual({ state: ["doing"] });
    expect(f({ tab: "all" })).toEqual({});
    expect(f({ page: "2" })).toEqual({ state: ["todo"] });
  });
  it("keep the request tabs and their filters", () => {
    expect(f({ tab: "new" })).toEqual({ status: ["new"] });
    expect(f({ tab: "spam" })).toEqual({ state: ["spam"] });
    expect(f({ tab: "waiting", who: "me", source: "pro" })).toEqual({ status: ["waiting"], who: ["me"], channel: ["pro"] });
    // every way a request arrives, the three the team writes down included (CON-313)
    expect(f({ kind: "request" })).toEqual({ state: ["todo"], channel: ["configurator", "contact", "other", "phone", "pro", "showroom", "whatsapp"] });
    expect(f({ who: "none" })).toEqual({ state: ["todo"], who: ["none"] });
  });
  it("ignore a request filter on another kind, as the old page did", () => {
    expect(f({ kind: "sav", who: "me", source: "pro" })).toEqual({ state: ["todo"], channel: ["sav"] });
  });
  it("a search looked through every tab", () => {
    expect(legacyInboxQuery({ tab: "todo", q: "salma" })).toBe("q=salma");
    expect(f({ tab: "won", q: "salma" })).toEqual({ status: ["won"] });
  });
  it("drop what they do not know, and leave a new address alone", () => {
    expect(f({ tab: "x", kind: "y", source: "z", who: "w" })).toEqual({ state: ["todo"] });
    expect(legacyInboxQuery({ q: "salma" })).toBeNull();
    expect(legacyInboxQuery({ f: "state:todo", sort: "at" })).toBeNull();
  });
});
