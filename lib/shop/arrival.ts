import { COVER_SIZES, GALLERY_SIZES, type Arrival } from "@/lib/arrivalPhoto";
import type { Product } from "./catalog";
import { FILM } from "./opening";
import { PLACEHOLDER, galleryFor } from "./images";
import { openingConfiguration } from "./rules";

/** The photo each shop page opens on (CON-366); see lib/arrivalPhoto.ts. */

/** the banner of the catalogue and of every category: the film's first frame (CON-369, CON-425) */
export function coverPhoto(): Arrival {
  return { src: FILM.poster, w: FILM.w, h: FILM.h, sizes: COVER_SIZES };
}

/** the first photo of a product's gallery, on the choice the buy box opens on (ADR 0013) */
export function productPhoto(p: Pick<Product, "images" | "variants" | "finishes" | "options">): Arrival {
  const im = galleryFor(p.images, openingConfiguration(p)).images[0] ?? PLACEHOLDER;
  return { src: im.src, w: im.w, h: im.h, sizes: GALLERY_SIZES };
}
