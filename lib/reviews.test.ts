import { describe, expect, it } from "vitest";
import { INSTAGRAM_HIGHLIGHT, MESSAGES } from "./reviews";
import { pages } from "./pages";

describe("reviews", () => {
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
