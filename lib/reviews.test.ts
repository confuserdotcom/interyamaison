import { describe, expect, it } from "vitest";
import { GOOGLE, REVIEWS } from "./reviews";

describe("reviews", () => {
  it("never shows more written reviews than the listing counts", () => {
    expect(REVIEWS.filter((r) => r.source === "google").length).toBeLessThanOrEqual(GOOGLE.count);
  });

  it("keeps the rating a real star score", () => {
    expect(GOOGLE.rating).toBeGreaterThanOrEqual(1);
    expect(GOOGLE.rating).toBeLessThanOrEqual(5);
    expect(GOOGLE.url).toMatch(/^https:\/\/www\.google\.com\/maps\?cid=\d+$/);
  });

  it("gives every review its own words and both translations", () => {
    for (const r of REVIEWS) {
      expect(r.text.trim()).not.toBe("");
      expect(r.fr.trim()).not.toBe("");
      expect(r.en.trim()).not.toBe("");
      expect(r.author.trim()).not.toBe("");
    }
  });
});
