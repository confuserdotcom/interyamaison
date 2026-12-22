import { Pic } from "@/components/site/Pic";
import { coverPhoto } from "@/lib/shop/arrival";
import { CatFilm } from "./CatFilm";

/**
 * The picture at the top of every catalogue page: the film over its own first frame (CON-369), and
 * the scrim that keeps the title readable. The title itself is the page's (Catalogue.tsx) and is
 * laid over this one by the grid of .cat-page, so it can change while the film plays on (CON-425).
 */
export function CatOpening() {
  const cover = coverPhoto();
  return (
    <div className="cat-opening">
      <span className="cat-hero-pic" data-parallax="0.15">
        <Pic src={cover.src} alt="" w={cover.w} h={cover.h} sizes={cover.sizes} priority />
        <CatFilm />
      </span>
      <span className="cat-hero-scrim" aria-hidden="true" />
    </div>
  );
}
