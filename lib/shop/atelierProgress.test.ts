import { describe, expect, it } from "vitest";
import { atelierProgress, orderPageOpen } from "./atelierProgress";

const day = 86_400_000;
const placed = "2026-12-01T10:00:00Z";
const at = (d: number) => new Date(Date.parse(placed) + d * day).toISOString();

describe("atelierProgress", () => {
  it("starts at the atelier order: no request or quote stage for a web order", () => {
    const p = atelierProgress({ status: "confirmed", at: at(1), steps: [] });
    expect(p.rows.map((r) => r.stage)).toEqual(["confirmed", "in_production", "ready", "out_for_delivery", "delivered"]);
    expect(p.current).toBe("confirmed");
    expect(p.rows[0]).toMatchObject({ done: true, current: true, at: at(1) });
  });

  it("follows the order into production, with the date of each step", () => {
    const p = atelierProgress({ status: "in_production", at: at(1), steps: [{ to: "in_production", at: at(3) }] });
    expect(p.current).toBe("in_production");
    expect(p.rows.find((r) => r.stage === "in_production")).toMatchObject({ done: true, current: true, at: at(3) });
    expect(p.rows.find((r) => r.stage === "ready")).toMatchObject({ done: false, current: false, at: null });
  });

  it("shows done as delivered", () => {
    expect(atelierProgress({ status: "done", at: at(1), steps: [{ to: "done", at: at(9) }] }).current).toBe("delivered");
  });

  it("on hold or cancelled: the last real step, with a flag", () => {
    const held = atelierProgress({ status: "on_hold", at: at(1), steps: [{ to: "in_production", at: at(2) }, { to: "on_hold", at: at(4) }] });
    expect(held).toMatchObject({ current: "in_production", onHold: true, cancelled: false });
    const gone = atelierProgress({ status: "cancelled", at: at(1), steps: [{ to: "cancelled", at: at(2) }] });
    expect(gone).toMatchObject({ current: "confirmed", onHold: false, cancelled: true });
  });
});

describe("orderPageOpen", () => {
  it("a web order alone: open for a week after it was placed, as before", () => {
    expect(orderPageOpen(placed, null, Date.parse(at(6.9)))).toBe(true);
    expect(orderPageOpen(placed, null, Date.parse(at(7.1)))).toBe(false);
  });

  it("converted and still being made: open however long the work takes", () => {
    const o = { status: "in_production", at: at(1), steps: [{ to: "in_production", at: at(2) }] };
    expect(orderPageOpen(placed, o, Date.parse(at(60)))).toBe(true);
  });

  it("delivered, done or cancelled: open for 90 days after, like the tracking link", () => {
    for (const status of ["delivered", "done", "cancelled"]) {
      const o = { status, at: at(1), steps: [{ to: "in_production", at: at(2) }, { to: status, at: at(20) }] };
      expect(orderPageOpen(placed, o, Date.parse(at(109)))).toBe(true);
      expect(orderPageOpen(placed, o, Date.parse(at(111)))).toBe(false);
    }
  });
});
