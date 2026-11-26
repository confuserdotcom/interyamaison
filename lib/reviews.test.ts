import { describe, expect, it } from "vitest";
import { GOOGLE, INSTAGRAM_HIGHLIGHT, MESSAGES, REVIEWS } from "./reviews";
import { pages } from "./pages";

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

  it("gives every Instagram message its words, both translations and a label for its language", () => {
    expect(MESSAGES.length).toBeGreaterThan(0);
    expect(new Set(MESSAGES.map((m) => m.text)).size).toBe(MESSAGES.length);
    for (const m of MESSAGES) {
      expect(m.text.trim()).not.toBe("");
      expect(m.fr.trim()).not.toBe("");
      expect(m.en.trim()).not.toBe("");
      for (const l of ["fr", "en"] as const) {
        if (m.lang !== l) expect(pages[l].home.reviewsFrom[m.lang]).toBeTruthy();
      }
    }
    expect(INSTAGRAM_HIGHLIGHT.url).toMatch(/^https:\/\/www\.instagram\.com\/stories\/highlights\/\d+\/$/);
  });
});
