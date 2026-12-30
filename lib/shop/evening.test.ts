import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { NEW_PIECES } from "./fresh";
import { SEED_PRODUCTS } from "./seed";
import { cardLighting, distinctViews, eveningPhoto, galleryLighting } from "./evening";

const isNew = (p: { slug: string }) => NEW_PIECES.includes(p.slug);

it("lights the matching frontal photo for every catalogue finish", () => {
  const masks = new Set();
  let count = 0;
  for (const product of SEED_PRODUCTS) {
    for (const image of product.images) {
      const light = eveningPhoto(image.src);
      if (!image.src.endsWith("-soir.jpg")) {
        expect(light).toBeNull();
        continue;
      }
      const front = product.images.find(i => i.src === light?.src);
      expect(front?.shot).toBe("packshot");
      expect(front?.shows).toEqual(image.shows);
      expect(light?.neutral).toBe(image.shows?.light === "neutral");
      expect(existsSync(`public/lighting/${light?.mask}.svg`)).toBe(true);
      masks.add(light?.mask);
      count++;
    }
  }
  expect(count).toBe(56);
  expect(masks.size).toBe(12);
});

it("leaves uploads and unrecognised scenes alone", () => {
  expect(eveningPhoto("https://example.com/catalog/pieces/entree-lune-soir.jpg")).toBeNull();
  expect(eveningPhoto("/catalog/pieces/custom-soir.jpg")).toBeNull();
});

it("gives each catalogue card lighting matched to its own lead photo", () => {
  // the pieces of 2026-12-30 have no light mask yet: the card shows them as they are
  const lit = SEED_PRODUCTS.filter((p) => !isNew(p));
  expect(lit).toHaveLength(27);
  for (const product of lit) {
    const lead = product.images[0].src;
    const paired = product.images.some(i => eveningPhoto(i.src)?.src === lead);
    expect(!!cardLighting(lead)).toBe(!paired);
  }
  expect(cardLighting("/catalog/pieces/neon-logo-warm-cote.jpg")).toBeUndefined();
});

it("lights every distinct gallery view and collapses only matched evening copies", () => {
  for (const product of SEED_PRODUCTS.filter((p) => !isNew(p))) {
    const views = distinctViews(product.images);
    for (const { src } of views) {
      expect(galleryLighting(src), src).toBeTruthy();
      expect(eveningPhoto(src)).toBeNull();
      const paired = eveningPhoto(src.replace(".jpg", "-soir.jpg"));
      if (paired) expect(galleryLighting(src)).toBe(paired.mask);
    }
  }
  expect(galleryLighting("https://example.com/catalog/pieces/neon-logo-warm.jpg")).toBeUndefined();
});
