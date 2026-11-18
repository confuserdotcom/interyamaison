import { describe, expect, it } from "vitest";
import { articles } from "./journal";
import { roomSlugs } from "./roomPages";

describe("journal", () => {
  it("has unique addresses and links only to rooms that exist", () => {
    expect(new Set(articles.map((a) => a.slug)).size).toBe(articles.length);
    for (const a of articles) if (a.room) expect(roomSlugs).toContain(a.room);
  });

  it("tells the same article in both languages", () => {
    for (const a of articles) {
      expect(a.body.en.length, a.slug).toBe(a.body.fr.length);
      a.body.fr.forEach((s, i) => {
        expect(Boolean(a.body.en[i].h), `${a.slug} §${i}`).toBe(Boolean(s.h));
        expect(a.body.en[i].p.length, `${a.slug} §${i}`).toBe(s.p.length);
      });
    }
  });
});
