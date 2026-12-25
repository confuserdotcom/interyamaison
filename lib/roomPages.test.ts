import { describe, expect, it } from "vitest";
import { fromQuery, isRound } from "./mirror";
import { ROOM_OF, configLink, ideaSpec, roomPages, roomSlugs } from "./roomPages";
import { AMBIANCE, REAL_WORK, roomPhotos } from "./photos";
import { locales } from "./site";
import { existsSync } from "node:fs";
import { join } from "node:path";

describe("room pages", () => {
  it("have the same rooms and the same number of tips and ideas in every language", () => {
    for (const slug of roomSlugs) {
      const [fr, en] = locales.map((l) => roomPages[l].rooms[slug]);
      expect(en.tips).toHaveLength(fr.tips.length);
      expect(en.ideas.map((i) => i.spec)).toEqual(fr.ideas.map((i) => i.spec));
    }
  });

  it("open the configurator exactly on the idea described, in the right room", () => {
    for (const slug of roomSlugs) {
      for (const idea of roomPages.fr.rooms[slug].ideas) {
        const spec = ideaSpec(slug, idea);
        // nothing the idea asks for is clamped away by the configurator's limits
        for (const [k, v] of Object.entries(idea.spec)) {
          if (k === "height" && isRound(spec.shape)) continue;
          expect(spec[k as keyof typeof spec], `${slug} / ${idea.t} / ${k}`).toBe(v);
        }
        const link = configLink("fr", slug, idea);
        const back = fromQuery(new URLSearchParams(link.split("?")[1]));
        expect(back).toEqual(spec);
        expect(back.room).toBe(ROOM_OF[slug]);
      }
    }
  });

  it("show enough pictures, none of them twice (CON-458)", () => {
    for (const [slug, list] of Object.entries(roomPhotos)) {
      expect(list.length, slug).toBeGreaterThanOrEqual(6);
      expect(new Set(list.map((ph) => ph.src)).size, slug).toBe(list.length);
    }
    const cards = Object.values(roomPhotos).map((l) => l[0].src);
    expect(new Set(cards).size).toBe(cards.length);
  });

  it("call a made picture an ambiance picture, and keep them out of the real work", () => {
    for (const ph of [...Object.values(AMBIANCE), ...Object.values(roomPhotos).flat()]) expect(ph.alt.fr, ph.src).toMatch(/^Image d’ambiance/);
    const made = new Set([...Object.values(AMBIANCE), ...Object.values(roomPhotos).flat()].map((ph) => ph.src));
    for (const ph of REAL_WORK) { expect(made.has(ph.src), ph.src).toBe(false); expect(ph.alt.fr).not.toMatch(/ambiance/); }
  });

  it("only show photos that exist", () => {
    for (const list of [...Object.values(roomPhotos), Object.values(AMBIANCE), REAL_WORK])
      for (const ph of list) expect(existsSync(join(process.cwd(), "public", ph.src)), ph.src).toBe(true);
  });
});
