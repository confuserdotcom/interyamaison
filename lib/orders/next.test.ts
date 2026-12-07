import { describe, expect, it } from "vitest";
import { nextStep, orderStage } from "./next";

const base = { status: "confirmed" as const, left: 1000, held: 0, depositLeft: 0, due: null, today: "2026-12-07", reviewAsk: false };

describe("orderStage", () => {
  it("maps each status to the step it sits on", () => {
    expect(orderStage({ ...base, status: "confirmed" }).step).toBe("confirmed");
    expect(orderStage({ ...base, status: "in_production" }).step).toBe("production");
    expect(orderStage({ ...base, status: "on_hold" }).step).toBe("production");
    expect(orderStage({ ...base, status: "ready" }).step).toBe("delivery");
    expect(orderStage({ ...base, status: "out_for_delivery" }).step).toBe("delivery");
    expect(orderStage({ ...base, status: "delivered" }).step).toBe("paid");
    expect(orderStage({ ...base, status: "done" }).step).toBe("paid");
  });

  it("is finished only when delivered and nothing is left or with the courier", () => {
    expect(orderStage({ ...base, status: "delivered", left: 0 }).finished).toBe(true);
    expect(orderStage({ ...base, status: "delivered", left: 500 }).finished).toBe(false);
    expect(orderStage({ ...base, status: "delivered", left: 0, held: 500 }).finished).toBe(false);
    expect(orderStage({ ...base, status: "ready", left: 0 }).finished).toBe(false);
  });

  it("is late past the promised date until delivered, and while on hold", () => {
    expect(orderStage({ ...base, status: "in_production", due: "2026-12-06" }).late).toBe(true);
    expect(orderStage({ ...base, status: "in_production", due: "2026-12-07" }).late).toBe(false);
    expect(orderStage({ ...base, status: "delivered", due: "2026-12-01" }).late).toBe(false);
    expect(orderStage({ ...base, status: "on_hold" }).late).toBe(true);
  });

  it("has no step when cancelled", () => {
    expect(orderStage({ ...base, status: "cancelled" }).step).toBeNull();
  });
});

describe("nextStep", () => {
  it("asks for the deposit before anything else", () => {
    expect(nextStep({ ...base, depositLeft: 300 })).toEqual({ kind: "payment", deposit: true });
    expect(nextStep({ ...base, status: "in_production", depositLeft: 300 })).toEqual({ kind: "payment", deposit: true });
  });

  it("moves the order along its stages", () => {
    expect(nextStep(base)).toEqual({ kind: "status", to: "in_production" });
    expect(nextStep({ ...base, status: "in_production" })).toEqual({ kind: "status", to: "ready" });
    expect(nextStep({ ...base, status: "on_hold" })).toEqual({ kind: "status", to: "in_production" });
    expect(nextStep({ ...base, status: "ready" })).toEqual({ kind: "delivery" });
    expect(nextStep({ ...base, status: "out_for_delivery" })).toEqual({ kind: "delivery" });
  });

  it("asks for the balance once delivered, then for a review", () => {
    expect(nextStep({ ...base, status: "delivered", left: 400 })).toEqual({ kind: "payment", deposit: false });
    expect(nextStep({ ...base, status: "delivered", left: 0, reviewAsk: true })).toEqual({ kind: "review" });
    expect(nextStep({ ...base, status: "done", left: 0 })).toBeNull();
  });

  it("waits for the courier's money rather than asking the client again", () => {
    expect(nextStep({ ...base, status: "delivered", left: 0, held: 400 })).toBeNull();
  });

  it("offers nothing on a cancelled order", () => {
    expect(nextStep({ ...base, status: "cancelled", depositLeft: 300 })).toBeNull();
  });
});
