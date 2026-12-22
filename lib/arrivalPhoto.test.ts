import { describe, expect, it } from "vitest";
import { COVER_SIZES, GALLERY_SIZES, arriveAttr, arrivalPhoto as at, mainImgProps } from "./arrivalPhoto";
import { coverPhoto, productPhoto } from "./shop/arrival";
import { FILM } from "./shop/opening";
import { CATEGORIES } from "./shop/catalog";
import { galleryFor } from "./shop/images";
import { openingConfiguration } from "./shop/rules";
import { SEED_PRODUCTS } from "./shop/seed";

const arrivalPhoto = (path: string, attr?: string) => at(path, attr, coverPhoto());

describe("arrivalPhoto (CON-366)", () => {
  it("the catalogue and every category open on the film's first frame (CON-369, CON-425)", () => {
    const film = { src: FILM.poster, w: FILM.w, h: FILM.h, sizes: COVER_SIZES };
    expect(arrivalPhoto("/fr/catalogue")).toEqual(film);
    for (const c of CATEGORIES) {
      expect(arrivalPhoto(`/en/catalogue/${c.id}`)).toEqual(film);
      expect(arrivalPhoto(`/fr/catalogue/${c.id}/`)).toEqual(film);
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

  it("nothing for other pages, or a product link without its photo", () => {
    expect(arrivalPhoto("/fr")).toBeNull();
    expect(arrivalPhoto("/fr/atelier")).toBeNull();
    expect(arrivalPhoto("/de/catalogue")).toBeNull();
    expect(arrivalPhoto("/fr/produit/miroir")).toBeNull();
    expect(arrivalPhoto("/fr/produit/miroir", "x.jpg|0|10")).toBeNull();
    expect(arrivalPhoto("/fr/catalogue/miroirs/extra")).toBeNull();
  });

  it("the early fetch asks for the srcset and sizes the page's photo uses", () => {
    const p = mainImgProps(coverPhoto());
    expect(p.sizes).toBe(COVER_SIZES);
    expect(p.srcSet).toMatch(/ \d+w(,|$)/);
    expect(p.fetchPriority).toBe("high");
  });
});
