import { describe, expect, it } from "vitest";
import { stepState } from "./steps";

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
