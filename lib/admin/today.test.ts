import { describe, expect, it } from "vitest";
import { type Task, bucketOf, rankTasks } from "./today";

const now = new Date("2026-12-03T09:00:00Z");
const dayEnd = new Date("2026-12-04T00:00:00Z");
const t = (key: string, over: Partial<Task> = {}): Task => ({
  key, kind: "request", who: key, what: "", href: `/x/${key}`, at: null, late: false, ...over,
});

describe("bucketOf", () => {
  it("late wins whatever the time", () => {
    expect(bucketOf(t("a", { late: true, at: "2026-12-05T10:00:00Z" }), now, dayEnd)).toBe("late");
  });
  it("a time before the end of the day is today", () => {
    expect(bucketOf(t("a", { at: "2026-12-03T15:00:00Z" }), now, dayEnd)).toBe("today");
  });
  it("a time already passed but not marked late is still today", () => {
    expect(bucketOf(t("a", { at: "2026-12-03T07:00:00Z" }), now, dayEnd)).toBe("today");
  });
  it("after the end of the day is soon", () => {
    expect(bucketOf(t("a", { at: "2026-12-04T08:00:00Z" }), now, dayEnd)).toBe("soon");
  });
  it("no time at all is today: it waits on us, not on a date", () => {
    expect(bucketOf(t("a"), now, dayEnd)).toBe("today");
  });
});

describe("rankTasks", () => {
  it("groups late, then today, then soon, and drops empty groups", () => {
    const g = rankTasks([
      t("soon", { at: "2026-12-04T08:00:00Z" }),
      t("today", { at: "2026-12-03T15:00:00Z" }),
      t("late", { late: true, at: "2026-12-01T10:00:00Z" }),
    ], now, dayEnd);
    expect(g.map((x) => x.bucket)).toEqual(["late", "today", "soon"]);
    expect(g.map((x) => x.tasks.map((y) => y.key))).toEqual([["late"], ["today"], ["soon"]]);
    expect(rankTasks([t("a")], now, dayEnd).map((x) => x.bucket)).toEqual(["today"]);
  });
  it("within a group, the earliest time first, undated last", () => {
    const [g] = rankTasks([
      t("none"),
      t("b", { at: "2026-12-03T15:00:00Z" }),
      t("a", { at: "2026-12-03T10:00:00Z" }),
    ], now, dayEnd);
    expect(g.tasks.map((x) => x.key)).toEqual(["a", "b", "none"]);
  });
  it("a tie on time goes by kind: a client waiting before a stock line", () => {
    const at = "2026-12-03T10:00:00Z";
    const [g] = rankTasks([t("s", { kind: "stock", at }), t("r", { kind: "request", at }), t("q", { kind: "quote", at })], now, dayEnd);
    expect(g.tasks.map((x) => x.key)).toEqual(["r", "q", "s"]);
  });
  it("keeps every task exactly once", () => {
    const all = Array.from({ length: 30 }, (_, i) => t(`k${i}`, { late: i % 3 === 0, at: i % 2 ? `2026-12-0${3 + (i % 3)}T10:00:00Z` : null }));
    const out = rankTasks(all, now, dayEnd).flatMap((g) => g.tasks.map((x) => x.key));
    expect(out.sort()).toEqual(all.map((x) => x.key).sort());
  });
});
