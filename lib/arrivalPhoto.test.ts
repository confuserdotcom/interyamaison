import { describe, expect, it } from "vitest";
import { COVER_SIZES, FILM_COVER_SIZES, GALLERY_SIZES, arriveAttr, arrivalPhoto as at, mainImgProps } from "./arrivalPhoto";
import { coverPhoto, covers, productPhoto } from "./shop/arrival";
import { FILM } from "./shop/opening";
import { CATEGORIES } from "./shop/catalog";
import { galleryFor } from "./shop/images";
import { openingConfiguration } from "./shop/rules";
import { SEED_PRODUCTS } from "./shop/seed";

const C = covers();
const arrivalPhoto = (path: string, attr?: string) => at(path, attr, C);

describe("arrivalPhoto (CON-366)", () => {
  it("the catalogue opens on the film's first frame (CON-369), a category on its cover", () => {
    expect(arrivalPhoto("/fr/catalogue")).toEqual({ src: FILM.poster, w: FILM.w, h: FILM.h, sizes: FILM_COVER_SIZES });
    for (const c of CATEGORIES) {
      expect(arrivalPhoto(`/en/catalogue/${c.id}`)).toEqual({ src: c.cover.src, w: c.cover.w, h: c.cover.h, sizes: COVER_SIZES });
      expect(arrivalPhoto(`/fr/catalogue/${c.id}/`)).toEqual(coverPhoto(c.id));
    }
  });

  it("a product opens on the first photo of its gallery, which its card carries", () => {
    for (const p of SEED_PRODUCTS) {
      const first = galleryFor(p.images, openingConfiguration(p)).images[0];
      const a = productPhoto(p);
      expect(a.src).toBe(first.src);
      expect(a.sizes).toBe(GALLERY_SIZES);
      expect(arrivalPhoto(`/fr/produit/${p.slug}`, arriveAttr(a))).toEqual(a);
    }
  });

  it("nothing for other pages, an unknown category, or a product link without its photo", () => {
    expect(arrivalPhoto("/fr")).toBeNull();
    expect(arrivalPhoto("/fr/atelier")).toBeNull();
    expect(arrivalPhoto("/fr/catalogue/inconnu")).toBeNull();
    expect(arrivalPhoto("/de/catalogue")).toBeNull();
    expect(arrivalPhoto("/fr/produit/miroir")).toBeNull();
    expect(arrivalPhoto("/fr/produit/miroir", "x.jpg|0|10")).toBeNull();
    expect(arrivalPhoto("/fr/catalogue/miroirs/extra")).toBeNull();
  });

  it("the early fetch asks for the srcset and sizes the page's photo uses", () => {
    const p = mainImgProps(coverPhoto(null));
    expect(p.sizes).toBe(FILM_COVER_SIZES);
    expect(p.srcSet).toMatch(/ \d+w(,|$)/);
    expect(p.fetchPriority).toBe("high");
  });
});
