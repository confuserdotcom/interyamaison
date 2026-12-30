import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { allLooks } from "./looks";
import COLOURS from "./photoColours.json";

describe("ambiance pictures", () => {
  const used = new Set(allLooks());
  it("every choice has its picture, and its colour while it loads", () => {
    for (const src of used) {
      expect(existsSync(`public${src}`), src).toBe(true);
      expect(COLOURS, src).toHaveProperty([src]);
    }
  });
  // oak and walnut frames left the range on 2026-12-30 (CON-167): kept, not shown
  const retired = ["round", "arch", "capsule", "organic"].flatMap((s) => ["oak", "walnut"].map((f) => `/ambiance/mirror-${s}-${f}.webp`));
  it("ships no picture that nothing shows", () => {
    expect(readdirSync("public/ambiance").map((f) => `/ambiance/${f}`).filter((f) => !used.has(f)).sort()).toEqual([...retired].sort());
  });
});
