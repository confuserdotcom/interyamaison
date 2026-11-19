import { describe, expect, test } from "vitest";
import { BOARD, STEPS, isLate, parseSteps, progress } from "./steps";

describe("production steps", () => {
  test("progress counts done steps", () => {
    expect(progress([])).toEqual({ done: 0, total: 0, pct: 0, finished: false });
    expect(progress([{ done_at: "x" }, { done_at: null }, { done_at: null }])).toEqual({ done: 1, total: 3, pct: 33, finished: false });
    expect(progress([{ done_at: "x" }, { done_at: "y" }]).finished).toBe(true);
  });

  test("late only while still in the workshop", () => {
    expect(isLate("2026-11-10", "2026-11-19", "in_production")).toBe(true);
    expect(isLate("2026-11-19", "2026-11-19", "in_production")).toBe(false);
    expect(isLate("2026-11-10", "2026-11-19", "ready")).toBe(false);
    expect(isLate(null, "2026-11-19", "confirmed")).toBe(false);
  });

  test("the form's steps come back in workshop order, unknown ones dropped", () => {
    expect(parseSteps(["pack", "cut", "nope", "led", "cut"])).toEqual(["cut", "led", "pack"]);
    expect(parseSteps(["nope"])).toBeNull();
  });

  test("the board moves orders forward only", () => {
    const order = ["confirmed", "in_production", "ready"];
    for (const c of BOARD) if (c.next) expect(order.indexOf(c.next)).toBe(order.indexOf(c.status) + 1);
    expect(STEPS[0]).toBe("cut");
    expect(STEPS.at(-1)).toBe("pack");
  });
});
