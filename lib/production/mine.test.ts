import { describe, expect, it } from "vitest";
import { MINE_MAX, myWork } from "./mine";

const row = (n: number, status: string, due_on: string | null = null) => ({
  number: `C-2026-${String(n).padStart(4, "0")}`, status, due_on, city: "Oujda",
  items: [{ id: `i${n}`, label: "Arche", detail: "60 × 120 cm", qty: 1, steps: [{ id: `s${n}`, step: "cut", done_at: null }] }],
});

describe("the artisan's work list (CON-324)", () => {
  it("splits what to make, what is on hold and what is ready, and counts the late ones", () => {
    const w = myWork([row(1, "in_production", "2026-12-01"), row(2, "confirmed", "2027-01-10"), row(3, "on_hold", "2026-12-01"), row(4, "ready", "2026-12-01")], "2026-12-23");
    expect(w.todo.map((o) => o.number)).toEqual(["C-2026-0001", "C-2026-0002"]);
    expect(w.paused.map((o) => o.number)).toEqual(["C-2026-0003"]);
    expect(w.ready.map((o) => o.number)).toEqual(["C-2026-0004"]);
    expect([w.total, w.late]).toEqual([2, 1]);
  });
  it("keeps the first ones of a long list and still says how many there are", () => {
    const w = myWork(Array.from({ length: MINE_MAX + 5 }, (_, i) => row(i, "confirmed")), "2026-12-23");
    expect(w.todo).toHaveLength(MINE_MAX);
    expect(w.todo[0].number).toBe("C-2026-0000");
    expect(w.total).toBe(MINE_MAX + 5);
  });
  it("is empty, not broken, on an answer it does not know", () => {
    for (const x of [null, undefined, {}, [{ number: 1 }]]) expect(myWork(x, "2026-12-23").total).toBe(0);
  });
});
