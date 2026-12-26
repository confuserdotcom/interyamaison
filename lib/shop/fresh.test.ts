import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import COLOURS from "@/lib/photoColours.json";
import { CATEGORIES } from "./catalog";
import { ATELIER_PRODUCTS } from "./seedAtelier";
import { FRESH } from "./fresh";
import { galleryFor, imageProblems } from "./images";
import { openingConfiguration } from "./rules";
import { SEED_PRODUCTS } from "./seed";

const PIECES = "/catalog/pieces/";
const all = Object.values(FRESH).flat();
const pieces = all.filter((i) => i.src.startsWith(PIECES));

describe("the catalogue's pictures", () => {
  it("every product has its own, every file is there with its colour and at 4:5, and none is left unused", () => {
    expect(Object.keys(FRESH).sort()).toEqual(SEED_PRODUCTS.map((p) => p.slug).sort());
    for (const i of all) { expect(existsSync(`public${i.src}`), i.src).toBe(true); expect(COLOURS, i.src).toHaveProperty([i.src]); }
    for (const i of pieces) expect(i.h / i.w, i.src).toBe(1.25);
    expect(readdirSync("public/catalog/pieces").map((f) => PIECES + f).filter((s) => !pieces.some((i) => i.src === s))).toEqual([]);
  });

  it("no picture is shown on two products, and none twice on one", () => {
    expect(new Set(all.map((i) => i.src)).size).toBe(all.length);
  });

  it("every colour of every product shows that colour whole, from the side and close up, and no other colour", () => {
    for (const p of SEED_PRODUCTS.filter((x) => !ATELIER_PRODUCTS.includes(x))) {
      const opening = openingConfiguration(p);
      for (const finish of p.finishes?.map((f) => f.id) ?? [undefined]) {
        const g = galleryFor(p.images, { ...opening, finish }), name = `${PIECES}${p.slug}${finish ? `-${finish}` : ""}`;
        expect(g.exact, name).toBe(true);
        expect(g.images.slice(0, 3).map((i) => i.src), name).toEqual(["", "-cote", "-detail"].map((v) => `${name}${v}.jpg`));
        // a phone fetches the same view of the other colours ahead by its shot, and the card's hover picture is not its cover
        expect(g.images.slice(0, 3).map((i) => i.shot), name).toEqual(["packshot", "angle", "macro"]);
        for (const i of g.images) expect(i.shows?.finish, `${i.src} on ${finish}`).toBe(finish);
        expect(new Set(g.images.map((i) => i.alt.fr)).size, name).toBe(g.images.length);
        // after the three views, only the atelier's own photo of this piece
        expect(g.images.length, name).toBeLessThanOrEqual(4);
        for (const i of g.images.slice(3)) expect(i.src).toMatch(/^\/photos\//);
      }
    }
  });

  it("every combination has five matching views in the same order", () => {
    for (const p of ATELIER_PRODUCTS) {
      const opening = openingConfiguration(p), g = galleryFor(p.images, opening);
      expect(g.exact, p.slug).toBe(true);
      expect(g.images.map((i) => i.src), p.slug).toEqual(["", "-cote", "-detail", "-detail2", "-soir"].map((v) => `${PIECES}${p.slug}${v}.jpg`));
      let choices = [opening.choices];
      for (const group of p.options!) {
        choices = choices.flatMap((c) => group.values.map((v) => ({ ...c, [group.id]: v.id })));
      }
      for (const choice of choices) {
        const gallery = galleryFor(p.images, { ...opening, choices: choice });
        expect(gallery.exact, p.slug).toBe(true);
        expect(gallery.images.map((i) => i.shot), p.slug).toEqual(["packshot", "angle", "macro", "profile", "room"]);
        for (const lang of ["en", "fr"] as const) {
          expect(new Set(gallery.images.map((i) => i.alt[lang])).size).toBe(5);
        }
        for (const [key, value] of Object.entries(choice)) {
          if (key !== "matter") for (const img of gallery.images) expect(img.shows?.[key], img.src).toBe(value);
        }
      }
    }
  });

  it("the shelves' covers are pictures of the catalogue", () => {
    for (const c of CATEGORIES) expect(pieces.find((i) => i.src === c.cover.src), c.cover.src).toMatchObject({ w: c.cover.w, h: c.cover.h });
  });

  it("can be saved in the admin: each says it is an ambiance picture and shows a choice its product has", () => {
    for (const p of SEED_PRODUCTS) expect(imageProblems(p), p.slug).toEqual([]);
  });
});
