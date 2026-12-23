import { describe, expect, it, vi } from "vitest";
import type { Figures } from "./figures";
import { watchCost } from "./watch";

const settings = { person_day_cents: 200, company_day_cents: 500, month_cents: 5000, mad_per_usd_c: 1000 };
const figures: Figures = {
  day: "2026-12-23", today: { cost: 0, calls: 0 }, month: { cost: 45_000_000, calls: 9 }, days: [], people: [],
  tasks: { count: 0, median: null, p90: null }, recent: [],
  cache: { calls: 0, prompt: 0, read: 0 }, yesterday: { day: "2026-12-22", calls: 40, prompt: 100, read: 10 },
};
const now = new Date("2026-12-23T09:00:00Z");
const deps = (o: { on?: boolean; claimed?: string[]; sent?: number } = {}) => ({
  read: vi.fn().mockResolvedValue({ on: o.on ?? true, figures, settings }),
  claim: vi.fn(async (_k: string, s: string[]) => o.claimed ?? s),
  done: vi.fn().mockResolvedValue(undefined),
  notify: vi.fn().mockResolvedValue({ sent: o.sent ?? 1 }),
});

describe("the hourly check of the assistant's cost", () => {
  it("tells the owner once, in one notification", async () => {
    const d = deps();
    expect(await watchCost(now, d)).toEqual({ found: 2, told: 2 });
    expect(d.notify).toHaveBeenCalledTimes(1);
    expect(d.done).toHaveBeenCalledWith("assistant_cost", ["month:2026-12", "cache:2026-12-22"], true, { sent: 1 });
  });
  it("tells only what was not told before", async () => {
    const d = deps({ claimed: ["month:2026-12"] });
    expect(await watchCost(now, d)).toEqual({ found: 2, told: 1 });
    expect(d.notify.mock.calls[0][1].body).toContain("budget du mois");
    const again = deps({ claimed: [] });
    await watchCost(now, again);
    expect(again.notify).not.toHaveBeenCalled();
  });
  it("gives the alerts back when no device took them", async () => {
    const d = deps({ sent: 0 });
    expect(await watchCost(now, d)).toEqual({ found: 2, told: 0 });
    expect(d.done).toHaveBeenCalledWith("assistant_cost", expect.any(Array), false, undefined);
  });
  it("switched off, it claims and sends nothing", async () => {
    const d = deps({ on: false });
    expect(await watchCost(now, d)).toEqual({ found: 0, told: 0 });
    expect(d.claim).not.toHaveBeenCalled();
  });
});
