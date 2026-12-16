import { describe, expect, it } from "vitest";
import { stepState, stepSummary } from "./steps";

const ORDER_STEPS = ["quote", "production", "delivery", "paid"] as const;

describe("stepState", () => {
  it("points at the current step", () => {
    expect(stepState(ORDER_STEPS, "production")).toEqual({ active: 1, done: false });
  });

  it("counts the last step as done, so every dot shows a check", () => {
    expect(stepState(ORDER_STEPS, "paid", { lastIsDone: true })).toEqual({ active: 4, done: true });
  });

  it("starts at the beginning when the state is unknown", () => {
    expect(stepState(ORDER_STEPS, "cancelled")).toEqual({ active: 0, done: false });
  });
});

describe("stepSummary", () => {
  const STEPS = [
    { key: "quote", label: "Confirmée" },
    { key: "production", label: "Fabrication" },
    { key: "delivery", label: "Livraison" },
    { key: "paid", label: "Payée" },
  ] as const;

  it("names the current step, its number and the next one", () => {
    expect(stepSummary(STEPS, "quote")).toEqual({ number: 1, total: 4, label: "Confirmée", next: "Fabrication", percent: 25 });
  });

  it("has no next step on the last one", () => {
    expect(stepSummary(STEPS, "paid")).toEqual({ number: 4, total: 4, label: "Payée", next: null, percent: 100 });
  });

  it("starts at step 1 when the state is unknown", () => {
    expect(stepSummary(STEPS, "cancelled").number).toBe(1);
  });
});
