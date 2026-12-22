import { COVER_SIZES, type Covers, FILM_COVER_SIZES, GALLERY_SIZES, type Arrival } from "@/lib/arrivalPhoto";
import { CATEGORIES, type Product } from "./catalog";
import { FILM } from "./opening";
import { PLACEHOLDER, galleryFor } from "./images";
import { openingConfiguration } from "./rules";

/** The photo each shop page opens on (CON-366); see lib/arrivalPhoto.ts. */

/** the banner of one category, or for the catalogue itself (`null`) the film's first frame (CON-369) */
export function coverPhoto(cat: string | null): Arrival {
  const c = cat ? CATEGORIES.find((x) => x.id === cat)?.cover : undefined;
  if (!c) return { src: FILM.poster, w: FILM.w, h: FILM.h, sizes: FILM_COVER_SIZES };
  return { src: c.src, w: c.w, h: c.h, sizes: COVER_SIZES };
}

/** every banner, for the listener: a few lines in the page instead of the catalogue in its script */
export function covers(): Covers {
  return Object.fromEntries([["", coverPhoto(null)], ...CATEGORIES.map((c) => [c.id, coverPhoto(c.id)])]);
}

/** the first photo of a product's gallery, on the choice the buy box opens on (ADR 0013) */
export function productPhoto(p: Pick<Product, "images" | "variants" | "finishes" | "options">): Arrival {
  const im = galleryFor(p.images, openingConfiguration(p)).images[0] ?? PLACEHOLDER;
  return { src: im.src, w: im.w, h: im.h, sizes: GALLERY_SIZES };
}
