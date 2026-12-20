import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GAIN, MASTER, SOUNDS, WINDOW_MS, mayPlay } from "./sound";

describe("admin sounds", () => {
  it("plays the first sound, and any sound after a quiet moment", () => {
    expect(mayPlay(null, "toggle-on", 0)).toBe(true);
    expect(mayPlay({ name: "celebration", at: 0 }, "toggle-on", WINDOW_MS)).toBe(true);
  });

  it("keeps a stronger sound against a lesser one right after it", () => {
    // an order marked delivered plays the celebration; its toast must not add the plain success
    expect(mayPlay({ name: "celebration", at: 1000 }, "success", 1100)).toBe(false);
    expect(mayPlay({ name: "success", at: 1000 }, "success", 1100)).toBe(false);
  });

  it("lets a stronger sound through right after a lesser one", () => {
    expect(mayPlay({ name: "open", at: 1000 }, "caution", 1050)).toBe(true);
    expect(mayPlay({ name: "success", at: 1000 }, "celebration", 1050)).toBe(true);
  });

  it("has a small file and a level under 1 for every sound", () => {
    for (const n of SOUNDS) {
      const f = `public/admin/sounds/${n}.mp3`;
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size).toBeLessThan(40_000);
      expect(GAIN[n] * MASTER).toBeLessThanOrEqual(0.5);
    }
  });
});
