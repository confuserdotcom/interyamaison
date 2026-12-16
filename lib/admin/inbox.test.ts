import { describe, expect, it } from "vitest";
import { type InboxItem, isInboxLate, sortInbox, stateOf, statusesOf } from "./inbox";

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

describe("statusesOf", () => {
  it("lists what the Inbox shows of each kind: never spam, never a web order already in the workshop", () => {
    expect(statusesOf("request")).toEqual(["new", "waiting", "quoted", "won", "lost"]);
    expect(statusesOf("shop")).toEqual(["new", "confirmed"]);
    expect(statusesOf("review")).toEqual(["new", "approved", "hidden"]);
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
