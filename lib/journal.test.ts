import { describe, expect, it } from "vitest";
import { SEED_ARTICLES as articles, bodyText, parseBody } from "./journal";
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

describe("article text", () => {
  it("reads headings, paragraphs and blank lines", () => {
    expect(parseBody("Intro line one\nline two\n\n## Light\n\nWarm.\n\n\nNeutral.\n## Size\nSmall")).toEqual([
      { p: ["Intro line one line two"] },
      { h: "Light", p: ["Warm.", "Neutral."] },
      { h: "Size", p: ["Small"] },
    ]);
  });

  it("ignores Windows line ends, extra spaces and empty text", () => {
    expect(parseBody("  ##   Title  \r\n\r\n  a   b  ")).toEqual([{ h: "Title", p: ["a b"] }]);
    expect(parseBody("\n\n  \n")).toEqual([]);
    // "##" alone or without a space is text, not a heading
    expect(parseBody("##\n#3 is fine")).toEqual([{ p: ["## #3 is fine"] }]);
  });

  it("keeps every heading and paragraph, in order, through the admin text", () => {
    // a section with no heading joins the one above it: same page, one wrapper fewer
    const flat = (b: ReturnType<typeof parseBody>) => b.flatMap((s) => [...(s.h ? [`## ${s.h}`] : []), ...s.p]);
    for (const a of articles) for (const l of ["fr", "en"] as const) {
      const once = parseBody(bodyText(a.body[l]));
      expect(flat(once), `${a.slug} ${l}`).toEqual(flat(a.body[l]));
      expect(parseBody(bodyText(once))).toEqual(once);
    }
  });
});
