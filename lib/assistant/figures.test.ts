import { describe, expect, it } from "vitest";
import { frT } from "@/lib/admin/i18n/core";
import { type Figures, alertLines, alertsOf, alertPush, dollars, hitRate, inMad, readSettings, taskLimit } from "./figures";

const S = { person_day_cents: 200, company_day_cents: 500, month_cents: 5000, mad_per_usd_c: 1000 };
const quiet: Figures = {
  day: "2026-12-23", today: { cost: 0, calls: 0 }, month: { cost: 0, calls: 0 }, days: [], people: [],
  tasks: { count: 0, median: null, p90: null }, recent: [],
  cache: { calls: 0, prompt: 0, read: 0 }, yesterday: { day: "2026-12-22", calls: 0, prompt: 0, read: 0 },
};
const kinds = (f: Partial<Figures>, s = S) => alertsOf({ ...quiet, ...f }, s).map((a) => a.subject);

describe("what the assistant costs (CON-341)", () => {
  it("shows dollars and dirhams, and never hides a small cost behind a zero", () => {
    expect(dollars(1_234_567, "fr")).toBe("1,23 $");
    expect(dollars(1_234_567, "en")).toBe("$1.23");
    expect(dollars(0, "fr")).toBe("0,00 $");
    expect(dollars(3_000, "fr")).toBe("< 0,01 $");
    expect(dollars(3_000, "en")).toBe("< $0.01");
    // 1.234567 $ at 9.50 DH
    expect(inMad(1_234_567, 950)).toBe("11,73 MAD");
    expect(inMad(1_000_000, 1000)).toBe("10 MAD");
    expect(inMad(200, 1000)).toBe("< 0,01 MAD");
    expect(inMad(0, 1000)).toBe("0 MAD");
  });

  it("the hit rate is the part of the prompt read back from the cache; nothing read is no rate", () => {
    expect(hitRate({ calls: 1, prompt: 1000, read: 800 })).toBe(0.8);
    expect(hitRate({ calls: 0, prompt: 0, read: 0 })).toBeNull();
  });

  it("says nothing before any use", () => {
    expect(alertsOf(quiet, S)).toEqual([]);
  });
});

describe("alert: the cache works badly", () => {
  const day = (calls: number, read: number) => ({ yesterday: { day: "2026-12-22", calls, prompt: 1000, read } });
  it("under 80 % for a whole day", () => {
    expect(kinds(day(20, 799))).toEqual(["cache:2026-12-22"]);
    expect(kinds(day(20, 800))).toEqual([]);
  });
  it("not on a day with fewer than 20 calls: the first call of a task always writes", () => {
    expect(kinds(day(19, 0))).toEqual([]);
  });
});

describe("alert: a task costs far more than usual", () => {
  const f = (count: number, cost: number) => ({
    tasks: { count, median: 100_000, p90: 200_000 },
    recent: [{ id: "t1", at: "2026-12-23T10:00:00Z", cost, who: "Alae" }, { id: "t2", at: "2026-12-23T09:00:00Z", cost: 90_000, who: "Sara" }],
  });
  it("over three times the median, once ten tasks say what usual is", () => {
    expect(kinds(f(10, 300_001))).toEqual(["task:t1"]);
    expect(kinds(f(10, 300_000))).toEqual([]);
    expect(kinds(f(9, 900_000))).toEqual([]);
  });
  it("the page shows the same limit", () => {
    expect(taskLimit({ count: 10, median: 100_000, p90: 1 })).toBe(300_000);
    // cents of a cent: three times nothing is not worth a warning
    expect(taskLimit({ count: 10, median: 2_000, p90: 1 })).toBe(100_000);
    expect(taskLimit({ count: 9, median: 100_000, p90: 1 })).toBeNull();
  });

  it("the page says ten dear tasks in one line, led by the dearest", () => {
    const recent = [900_000, 500_000, 400_000].map((cost, i) => ({ id: `t${i}`, at: "", cost, who: "Sara" }));
    const all = alertsOf({ ...quiet, month: { cost: 45_000_000, calls: 9 }, tasks: { count: 10, median: 100_000, p90: 1 }, recent }, S);
    expect(all).toHaveLength(4);
    const lines = alertLines(all, frT);
    expect(lines.map((l) => l.kind)).toEqual(["month", "task"]);
    expect(lines[1].text).toMatch(/Sara a coûté 0,90.*2 autres tâches aussi\.$/);
  });
});

describe("alert: the month's budget", () => {
  it("at 80 %, once per month", () => {
    expect(kinds({ month: { cost: 40_000_000, calls: 1 } })).toEqual(["month:2026-12"]);
    expect(kinds({ month: { cost: 39_999_999, calls: 1 } })).toEqual([]);
  });
});

it("one push for one alert says it; several say how many", () => {
  const one = alertsOf({ ...quiet, month: { cost: 45_000_000, calls: 1 } }, S);
  expect(alertPush(one)).toMatchObject({ title: "Coût de l'assistant", body: "90 % du budget du mois est dépensé (45,00 $ sur 50,00 $).", url: "/admin/settings/assistant" });
  const two = alertsOf({ ...quiet, month: { cost: 45_000_000, calls: 1 }, yesterday: { day: "2026-12-22", calls: 30, prompt: 100, read: 10 } }, S);
  expect(alertPush(two).body).toBe("2 points à regarder");
});

describe("the owner's form", () => {
  const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
  const good = { person: "2", company: "5", month: "50", rate: "9,85" };
  it("reads dollars and the rate as whole hundredths", () => {
    expect(readSettings(form(good))).toEqual({ ok: true, value: { person_day_cents: 200, company_day_cents: 500, month_cents: 5000, mad_per_usd_c: 985 } });
    expect(readSettings(form({ ...good, person: "0", company: "0" }))).toMatchObject({ ok: true, value: { person_day_cents: 0, company_day_cents: 0 } });
    expect(readSettings(form({ ...good, person: "1.5" }))).toMatchObject({ ok: true, value: { person_day_cents: 150 } });
  });
  it("names each field that is wrong", () => {
    const r = readSettings(form({ person: "deux", company: "1001", month: "0", rate: "" }));
    expect(r.ok ? [] : Object.keys(r.errors).sort()).toEqual(["company", "month", "person", "rate"]);
  });
  it("a person's cap above the atelier's would never be reached", () => {
    expect(readSettings(form({ ...good, person: "6" }))).toMatchObject({ ok: false, errors: { person: expect.stringContaining("L'atelier") } });
  });
});
