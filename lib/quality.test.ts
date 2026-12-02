import { describe, expect, it } from "vitest";
import { EXPORT_QUALITY, QUALITY, START_TIER, reflectorSize, stepDown, stepUp } from "./quality";

describe("quality tiers", () => {
  it("each step up costs more on every axis", () => {
    for (let i = 1; i < QUALITY.length; i++) {
      expect(QUALITY[i].dpr).toBeGreaterThan(QUALITY[i - 1].dpr);
      expect(QUALITY[i].shadow).toBeGreaterThan(QUALITY[i - 1].shadow);
      expect(QUALITY[i].reflector).toBeGreaterThan(QUALITY[i - 1].reflector);
    }
  });
  it("each step up may cost more per frame, and only the lowest holds the reflection still", () => {
    for (let i = 1; i < QUALITY.length; i++) {
      expect(QUALITY[i].maxTris).toBeGreaterThan(QUALITY[i - 1].maxTris);
      expect(QUALITY[i].maxCalls).toBeGreaterThan(QUALITY[i - 1].maxCalls);
    }
    expect(QUALITY.map((q) => q.reflectStatic)).toEqual([true, false, false]);
    expect(QUALITY.map((q) => q.ao)).toEqual(["off", "half", "full"]);
  });
  it("sizes are powers of two, as GPUs like", () => {
    for (const q of QUALITY) for (const n of [q.shadow, q.reflector]) expect(Math.log2(n) % 1).toBe(0);
  });
  it("steps stay within the table", () => {
    expect(stepDown(0)).toBe(0);
    expect(stepUp(QUALITY.length - 1)).toBe(QUALITY.length - 1);
    expect(stepUp(stepDown(START_TIER))).toBe(START_TIER);
  });
  it("only the lowest step loses the glow", () => {
    expect(QUALITY.map((q) => q.post)).toEqual([false, ...QUALITY.slice(1).map(() => true)]);
  });
  it("the downloaded image outdoes the best live step", () => {
    const top = QUALITY[QUALITY.length - 1];
    expect(EXPORT_QUALITY.shadow).toBeGreaterThan(top.shadow);
    expect(EXPORT_QUALITY.reflector).toBeGreaterThan(top.reflector);
    expect(EXPORT_QUALITY.post).toBe(true);
  });
  it("a row of mirrors shares the reflection budget", () => {
    expect(reflectorSize(QUALITY[2], 1)).toBe(1024);
    expect(reflectorSize(QUALITY[2], 3)).toBe(512);
  });
});
