import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import COLOURS from "@/lib/photoColours.json";
import type { Img } from "./catalog";
import { CATEGORIES } from "./catalog";
import { FRESH, freshPictures, retired } from "./fresh";
import { galleryFor } from "./images";
import { openingConfiguration } from "./rules";
import { SEED_PRODUCTS } from "./seed";

const lune = SEED_PRODUCTS.find((p) => p.slug === "miroir-rond-led")!;
const all = Object.values(FRESH).flat();
const stored = (slug: string, file: string, more: Partial<Img> = {}): Img => ({ src: `https://x.supabase.co/storage/v1/object/public/products/${slug}/${file}`, w: 4, h: 5, alt: { fr: "", en: "" }, source: "ai", ...more });

describe("the catalogue's new pictures", () => {
  it("every product has one, every picture is there with its colour, and none is left unused", () => {
    for (const p of SEED_PRODUCTS) expect(FRESH, p.slug).toHaveProperty([p.slug]);
    for (const i of all) { expect(existsSync(`public${i.src}`), i.src).toBe(true); expect(COLOURS, i.src).toHaveProperty([i.src]); expect(i.h / i.w).toBe(1.25); }
    expect(readdirSync("public/catalog/pieces").map((f) => `/catalog/pieces/${f}`).filter((s) => !all.some((i) => i.src === s))).toEqual([]);
  });

  it("shows every product whole, from the side and close up", () => {
    for (const [slug, l] of Object.entries(FRESH)) {
      expect(l.slice(0, 3).map((i) => i.src), slug).toEqual(["", "-cote", "-detail"].map((v) => `/catalog/pieces/${slug}${v}.jpg`));
      for (const i of l.slice(1, 3)) expect(i.shows, i.src).toEqual(l[0].shows);
      expect(new Set(l.map((i) => i.alt.fr)).size, slug).toBe(l.length);
    }
  });

  it("opens every product and card, with no stand-in left anywhere", () => {
    for (const p of SEED_PRODUCTS.map(freshPictures)) {
      expect(p.images[0], p.slug).toBe(FRESH[p.slug][0]);
      expect(galleryFor(p.images, openingConfiguration(p)).images[0].src, p.slug).toBe(FRESH[p.slug][0].src);
      expect(p.images.some((i) => i.src.includes("standin")), p.slug).toBe(false);
    }
    expect(CATEGORIES.some((c) => c.cover.src.includes("standin"))).toBe(false);
  });

  it("keeps the atelier's photos, the pictures of each choice and what the owner adds; drops the room renders", () => {
    const own = stored(lune.slug, "photo-0123456789ab.jpg", { source: "photo" }), pack = stored(lune.slug, "packshot-0123456789ab.jpg", { shot: "packshot", shows: { finish: "neutral" } });
    const room = stored(lune.slug, "room-0123456789ab.jpg", { shot: "room" }), later = stored(lune.slug, "room-ba9876543210.jpg", { shot: "room", source: "ambiance" });
    const out = freshPictures({ ...lune, images: [own, pack, room, later] }).images;
    expect(out.slice(FRESH[lune.slug].length)).toEqual([own, pack, later]);
    // the cool light has its own packshot: it opens, not the warm picture
    expect(galleryFor(out, { size: "80", finish: "neutral", choices: {} }).images[0]).toBe(pack);
  });

  it("the prayer corner's photo stays on the prayer corner only", () => {
    const i = { src: "/photos/cnc-coin-priere.jpg" };
    expect(retired("claustra-moucharabieh", i)).toBe(true);
    expect(retired("coin-priere-cnc", i)).toBe(false);
  });

  it("does nothing twice, and leaves another product alone", () => {
    const once = freshPictures(lune);
    expect(freshPictures(once).images).toEqual(once.images);
    const other = { ...lune, slug: "autre" };
    expect(freshPictures(other)).toBe(other);
  });
});
