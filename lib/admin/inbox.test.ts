import { describe, expect, it } from "vitest";
import { type InboxItem, inboxHref, isInboxLate, pageOf, readInbox, sortInbox, stateOf, statusesFor } from "./inbox";

const now = new Date("2026-12-04T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
const item = (key: string, at: string, late = false): InboxItem => ({
  key, kind: "request", ref: key, who: key, phone: null, summary: null, at, status: "new", late, href: `/x/${key}`, tags: [],
});

describe("stateOf", () => {
  it("puts what waits on the team in À traiter", () => {
    expect(stateOf("request", "new")).toBe("todo");
    expect(stateOf("request", "waiting")).toBe("todo");
    expect(stateOf("lead", "open")).toBe("todo");
    expect(stateOf("shop", "new")).toBe("todo");
    expect(stateOf("review", "new")).toBe("todo");
    expect(stateOf("sav", "open")).toBe("todo");
  });
  it("puts what is under way in En cours", () => {
    expect(stateOf("request", "quoted")).toBe("doing");
    expect(stateOf("shop", "confirmed")).toBe("doing");
    expect(stateOf("sav", "in_progress")).toBe("doing");
  });
  it("puts the rest in done", () => {
    expect(stateOf("request", "won")).toBe("done");
    expect(stateOf("lead", "handled")).toBe("done");
    expect(stateOf("review", "approved")).toBe("done");
    expect(stateOf("sav", "resolved")).toBe("done");
  });
});

describe("statusesFor", () => {
  it("lists the statuses a tab reads for each kind", () => {
    expect(statusesFor("request", "todo")).toEqual(["new", "waiting"]);
    expect(statusesFor("sav", "doing")).toEqual(["in_progress"]);
    expect(statusesFor("review", "doing")).toEqual([]);
  });
  it("reads everything but spam on Tout, so junk stays out of sight", () => {
    expect(statusesFor("request", "all")).not.toContain("spam");
    expect(statusesFor("request", "all")).toContain("won");
  });
  it("reads exactly the asked status when one is chosen", () => {
    expect(statusesFor("request", "all", "spam")).toEqual(["spam"]);
  });
});

describe("readInbox", () => {
  it("defaults to À traiter, every kind, page 1", () => {
    expect(readInbox({})).toEqual({ tab: "todo", kind: null, status: null, source: null, who: null, q: "", page: 1 });
  });
  it("keeps the old request tabs working (bookmarks, push links, e2e)", () => {
    expect(readInbox({ tab: "spam" })).toMatchObject({ tab: "all", kind: "request", status: "spam" });
    expect(readInbox({ tab: "new" })).toMatchObject({ tab: "todo", kind: "request", status: "new" });
    expect(readInbox({ tab: "quoted" })).toMatchObject({ tab: "doing", kind: "request", status: "quoted" });
  });
  it("drops values it does not know", () => {
    expect(readInbox({ tab: "drop table", kind: "x", source: "y", who: "z", page: "-4" })).toMatchObject({ tab: "todo", kind: null, source: null, who: null, page: 1 });
  });
  it("caps the search and the page", () => {
    expect(readInbox({ q: "a".repeat(200) }).q).toHaveLength(60);
    expect(readInbox({ page: "500" }).page).toBe(10);
  });
  it("keeps request-only filters only when they mean something", () => {
    expect(readInbox({ source: "pro", who: "me" })).toMatchObject({ source: "pro", who: "me" });
  });
});

describe("inboxHref", () => {
  it("builds the address with only what is set, and resets the page", () => {
    const cur = readInbox({ tab: "doing", kind: "sav", page: "3" });
    expect(inboxHref(cur, { tab: "todo" })).toBe("/admin/requests?kind=sav");
    expect(inboxHref(cur, { kind: null })).toBe("/admin/requests?tab=doing");
    expect(inboxHref(cur, { page: 2 })).toBe("/admin/requests?tab=doing&kind=sav&page=2");
  });
});

describe("isInboxLate", () => {
  it("is late after a day without an answer", () => {
    expect(isInboxLate("request", "new", hoursAgo(25), false, now)).toBe(true);
    expect(isInboxLate("request", "new", hoursAgo(25), true, now)).toBe(false);
    expect(isInboxLate("request", "new", hoursAgo(2), false, now)).toBe(false);
    expect(isInboxLate("shop", "new", hoursAgo(30), false, now)).toBe(true);
    expect(isInboxLate("lead", "open", hoursAgo(30), false, now)).toBe(true);
    expect(isInboxLate("sav", "open", hoursAgo(30), false, now)).toBe(true);
  });
  it("never calls praise or finished work late", () => {
    expect(isInboxLate("review", "new", hoursAgo(300), false, now)).toBe(false);
    expect(isInboxLate("request", "won", hoursAgo(300), false, now)).toBe(false);
    expect(isInboxLate("sav", "in_progress", hoursAgo(300), false, now)).toBe(false);
  });
});

describe("sortInbox", () => {
  it("puts late first, longest waiting on top, then the newest", () => {
    const out = sortInbox([
      item("fresh", hoursAgo(1)),
      item("late-a", hoursAgo(30), true),
      item("older", hoursAgo(5)),
      item("late-b", hoursAgo(90), true),
    ]);
    expect(out.map((i) => i.key)).toEqual(["late-b", "late-a", "fresh", "older"]);
  });
});

describe("pageOf", () => {
  it("slices a page and says if there is more", () => {
    const all = Array.from({ length: 7 }, (_, i) => item(`k${i}`, hoursAgo(i)));
    expect(pageOf(all, 1, 3)).toEqual({ items: all.slice(0, 3), more: true });
    expect(pageOf(all, 3, 3)).toEqual({ items: all.slice(6, 7), more: false });
  });
});
