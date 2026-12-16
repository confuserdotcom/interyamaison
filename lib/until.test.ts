import { describe, expect, it, vi } from "vitest";
import { until } from "./until";

describe("until", () => {
  it("answers at once when the condition already holds", async () => {
    vi.useFakeTimers();
    const p = until(() => true, 5000);
    await expect(p).resolves.toBe(true);
    vi.useRealTimers();
  });

  it("answers as soon as the condition comes true", async () => {
    vi.useFakeTimers();
    let ready = false;
    const p = until(() => ready, 5000, 100);
    await vi.advanceTimersByTimeAsync(300);
    ready = true;
    await vi.advanceTimersByTimeAsync(100);
    await expect(p).resolves.toBe(true);
    vi.useRealTimers();
  });

  it("gives up after the time allowed, so nobody waits for ever", async () => {
    vi.useFakeTimers();
    const p = until(() => false, 1000, 100);
    await vi.advanceTimersByTimeAsync(1100);
    await expect(p).resolves.toBe(false);
    vi.useRealTimers();
  });
});
