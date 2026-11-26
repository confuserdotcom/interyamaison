import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { animateNumber, easeOutCubic, prefersReducedMotion } from "./usePriceCount";

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("window", { matchMedia: (q: string) => ({ matches: reduce && q.includes("reduce") }) });
}

describe("easeOutCubic", () => {
  it("runs 0 → 1, fast first", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
  });
});

describe("animateNumber", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 16) as unknown as number);
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
    mockMatchMedia(false);
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it("reaches the target after 400 ms, passing through intermediate values", () => {
    const seen: number[] = [];
    animateNumber(100, 500, 400, (v) => seen.push(v));
    vi.advanceTimersByTime(200);
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.at(-1)!).toBeGreaterThan(100);
    expect(seen.at(-1)!).toBeLessThan(500);
    vi.advanceTimersByTime(400);
    expect(seen.at(-1)).toBe(500);
  });

  it("can be cancelled", () => {
    const seen: number[] = [];
    const stop = animateNumber(0, 10, 400, (v) => seen.push(v));
    stop();
    vi.advanceTimersByTime(1000);
    expect(seen).toEqual([]);
  });

  it("returns the target at once under reduced motion", () => {
    mockMatchMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    const seen: number[] = [];
    animateNumber(100, 500, 400, (v) => seen.push(v));
    expect(seen).toEqual([500]);
  });
});
