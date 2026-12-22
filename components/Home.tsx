import { Atelier } from "@/components/home/Atelier";
import { BestSellers } from "@/components/home/BestSellers";
import { Families } from "@/components/home/Families";
import { Hero } from "@/components/home/Hero";
import { Reviews } from "@/components/home/Reviews";
import { WallStory } from "@/components/home/WallStory";
import { getHeroFilm } from "@/lib/heroChoice";
import { getOwnReviews } from "@/lib/publicReviews";
import { HERO_FILMS } from "@/lib/heroFilm";
import { minPrice } from "@/lib/shop/catalog";
import { getProducts, getReviews, getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/money";
import type { Locale } from "@/lib/site";
import "./home/home.css";

/** The home page (decision 3A): hero, families, studio teaser, best sellers, atelier, reviews; the footer closes it. The rest slides up over the pinned hero like a curtain. */
export async function Home({ lang }: { lang: Locale }) {
  const [products, reviews, settings, own, film] = await Promise.all([getProducts(), getReviews(), getShopSettings(), getOwnReviews(), getHeroFilm()]);
  const from = mad(Math.min(...products.map(minPrice)), lang);
  return (
    <>
      <Hero lang={lang} from={from} film={HERO_FILMS[film]} />
      <div className="curtain">
        <Families lang={lang} products={products} />
        <WallStory lang={lang} />
        <BestSellers lang={lang} products={products} />
        <Atelier lang={lang} promise={settings.promise} />
        <Reviews lang={lang} reviews={reviews} own={own} />
      </div>
    </>
  );
}
