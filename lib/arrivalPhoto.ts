import { getImageProps } from "next/image";
import { skipOptimizer } from "@/lib/imageSrc";

/**
 * The photo a page opens on (CON-366). The page draws it with these values and the links to the
 * page fetch it early with the same ones, so there is one list and the early fetch is the same
 * download the page then uses. A page that picks its main photo any other way is a bug.
 * This file is light on purpose: the listener that runs on every page imports it. Which photo each
 * page opens on is in lib/shop/arrival.ts, on the server.
 */
export type Arrival = { src: string; w: number; h: number; sizes: string };
/** the catalogue's banner under "", each category's under its id */
export type Covers = Record<string, Arrival>;

/** a category's banner: full width */
export const COVER_SIZES = "100vw";
/** the catalogue's banner, the film's wide first frame: a phone's banner is about 300 px tall, so the
 *  16:9 picture that covers it is drawn some 580 px wide, more than the screen */
export const FILM_COVER_SIZES = "max(100vw, 580px)";
/** the product gallery's main photo: half the page on a desktop, full width on a phone */
export const GALLERY_SIZES = "(min-width:901px) 52vw, 100vw";

/** a product link carries its photo, since the address alone does not say it: "src|w|h" */
export function arriveAttr(a: Arrival): string {
  return `${a.src}|${a.w}|${a.h}`;
}

/**
 * The photo behind a link: the catalogue and its categories from the address, a product from the
 * link's data-arrive. null for every other page, and for an address outside the shop's pages.
 */
export function arrivalPhoto(pathname: string, attr: string | null | undefined, covers: Covers): Arrival | null {
  const m = /^\/(fr|en)\/(catalogue|produit)(?:\/([^/?#]+))?\/?$/.exec(pathname);
  if (!m) return null;
  if (m[2] === "catalogue") return covers[m[3] ?? ""] ?? null;
  if (!m[3] || !attr) return null;
  const [src, w, h] = attr.split("|");
  const W = Number(w), H = Number(h);
  if (!src || !(W > 0) || !(H > 0)) return null;
  return { src, w: W, h: H, sizes: GALLERY_SIZES };
}

/** the <img> props of a page's main photo: Pic draws it with them and the early fetch asks for them */
export function mainImgProps(a: Arrival, alt = "") {
  return getImageProps({
    src: a.src, alt, width: a.w, height: a.h, sizes: a.sizes, quality: 78,
    loading: "eager", fetchPriority: "high", unoptimized: skipOptimizer(a.src),
  }).props;
}
