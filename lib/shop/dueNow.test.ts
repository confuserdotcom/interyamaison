import { describe, expect, it } from "vitest";
import { dueNow } from "./dueNow";

// CON-221: the order page offers what is due now, never the deposit a second time
describe("dueNow", () => {
  it("unpaid order with a deposit: the deposit", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 0 })).toEqual({ amount: 1500, stage: "deposit" });
  });

  it("part of the deposit paid: the rest of the deposit", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 500 })).toEqual({ amount: 1000, stage: "deposit" });
  });

  it("deposit paid: the balance, not the deposit again", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 1500 })).toEqual({ amount: 3500, stage: "balance" });
  });

  it("part of the balance paid: what is left", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 4000 })).toEqual({ amount: 1000, stage: "balance" });
  });

  it("fully paid: nothing", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 5000 })).toEqual({ amount: 0, stage: "paid" });
  });

  it("more than the total recorded (staff added cash by hand): nothing, never negative", () => {
    expect(dueNow({ total: 5000, deposit: 1500, paid: 5200 })).toEqual({ amount: 0, stage: "paid" });
  });

  it("order with no deposit, unpaid: the whole total", () => {
    expect(dueNow({ total: 1200, deposit: 0, paid: 0 })).toEqual({ amount: 1200, stage: "full" });
  });

  it("order with no deposit, partly paid: what is left of the total", () => {
    expect(dueNow({ total: 1200, deposit: 0, paid: 200 })).toEqual({ amount: 1000, stage: "balance" });
  });

  it("a deposit larger than the total cannot ask for more than the total", () => {
    expect(dueNow({ total: 1000, deposit: 1500, paid: 0 })).toEqual({ amount: 1000, stage: "deposit" });
  });
});
