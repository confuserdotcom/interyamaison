import { describe, expect, it } from "vitest";
import { type ArticleValues, formToArticle, parseArticle } from "./journalForm";

const ok: ArticleValues = {
  slug: "miroir-entree", status: "draft", published_on: "2026-12-02", room: "entree",
  title_fr: "Titre", title_en: "Title", description_fr: "Résumé", description_en: "Summary",
  body_fr: "## Partie\n\nUn paragraphe.", body_en: "## Part\n\nA paragraph.",
};

const form = (v: Record<string, string>) => { const f = new FormData(); for (const [k, x] of Object.entries(v)) f.set(k, x); return f; };

describe("article form", () => {
  it("accepts a full article and empties the room when none is picked", () => {
    expect(parseArticle(ok)).toMatchObject({ ok: true, row: { room: "entree" } });
    expect(parseArticle({ ...ok, room: "" })).toMatchObject({ ok: true, row: { room: null } });
  });

  it("asks for the English only once the article goes on the site", () => {
    const fr = { ...ok, title_en: "", description_en: "", body_en: "" };
    expect(parseArticle({ ...fr, status: "hidden" }).ok).toBe(true);
    const r = parseArticle(fr);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["body_en", "description_en", "title_en"]);
  });

  it("refuses bad addresses, dates, rooms, long text and headings with no text", () => {
    const r = parseArticle({ ...ok, slug: "Miroir entrée", published_on: "2026-02-30", room: "garage", title_fr: "x".repeat(141), body_fr: "## Only a heading" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["body_fr", "published_on", "room", "slug", "title_fr"]);
    expect(parseArticle({ ...ok, slug: "-a" }).ok).toBe(false);
    expect(parseArticle({ ...ok, slug: "a--b" }).ok).toBe(false);
  });

  it("reads the form, trimming text and lowering the address; an unknown status hides", () => {
    const v = formToArticle(form({ ...ok, slug: "  Miroir-Entree ", title_fr: "  Titre ", status: "published" }));
    expect(v).toMatchObject({ slug: "miroir-entree", title_fr: "Titre", status: "hidden" });
  });
});
