import { Atelier } from "@/components/home/Atelier";
import { BestSellers } from "@/components/home/BestSellers";
import { Families } from "@/components/home/Families";
import { Hero } from "@/components/home/Hero";
import { PhotoBand } from "@/components/home/PhotoBand";
import { Reviews } from "@/components/home/Reviews";
import { WallStory } from "@/components/home/WallStory";
import { minPrice } from "@/lib/shop/catalog";
import { getProducts, getReviews, getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";

/** The home page, seven sections: each one idea and one action. */
export async function Home({ lang }: { lang: Locale }) {
  const [products, { reviews, sample }, settings] = await Promise.all([getProducts(), getReviews(), getShopSettings()]);
  const from = mad(Math.min(...products.map(minPrice)), lang);
  return (
    <>
      <Hero lang={lang} from={from} />
      <Families lang={lang} products={products} />
      <WallStory lang={lang} />
      <BestSellers lang={lang} products={products} />
      <PhotoBand lang={lang} />
      <Atelier lang={lang} promise={settings.promise} />
      <Reviews lang={lang} reviews={reviews} sample={sample} />
    </>
  );
}
