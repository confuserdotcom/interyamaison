import { describe, expect, it } from "vitest";
import { keepView } from "./images";

const pics = (...shots: (string | undefined)[]) => shots.map((shot) => ({ shot }));

describe("keepView", () => {
  it("stays on the same shot when the new choice has it, wherever it sits", () => {
    expect(keepView(pics("packshot", "closeup", "room"), 1, pics("packshot", "closeup", "room"))).toBe(1);
    expect(keepView(pics("packshot", "closeup", "room"), 1, pics("packshot", "room", "closeup"))).toBe(2);
  });

  it("keeps the place when the shot is missing and the place exists", () => {
    expect(keepView(pics("packshot", "closeup", "room"), 2, pics("packshot", "detail", "angle"))).toBe(2);
    expect(keepView(pics(undefined, undefined), 1, pics(undefined, undefined))).toBe(1);
  });

  it("goes to the first picture when neither the shot nor the place exists", () => {
    expect(keepView(pics("packshot", "closeup", "room"), 2, pics("packshot"))).toBe(0);
    expect(keepView(pics("packshot"), 0, [])).toBe(0);
  });
});
