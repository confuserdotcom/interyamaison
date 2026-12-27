import { Btn } from "@/components/site/Btn";
import { Atelier } from "@/components/home/Atelier";
import { WoodWall } from "@/components/boiserie/WoodWall";
import { Hero } from "@/components/home/Hero";
import { MirrorShelf } from "@/components/home/MirrorShelf";
import { More } from "@/components/home/More";
import { NeonBand } from "@/components/home/NeonBand";
import { Reviews } from "@/components/home/Reviews";
import { MirrorLooks } from "@/components/looks/MirrorLooks";
import { BeforeAfter } from "@/components/looks/BeforeAfter";
import { Studio3D } from "@/components/home/Studio3D";
import { WoodLooks } from "@/components/looks/WoodLooks";
import { Title } from "@/components/site/Title";
import { getHeroFilm } from "@/lib/heroChoice";
import { getOwnReviews } from "@/lib/publicReviews";
import { HERO_FILMS } from "@/lib/heroFilm";
import { studioLooks } from "@/lib/studioLooks";
import { minPrice, onQuote } from "@/lib/shop/catalog";
import { getProducts, getReviews, getShopSettings } from "@/lib/shop/data";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/money";
import type { Locale } from "@/lib/site";
import "./home/home.css";
import "./home/motion.css";

/** The home page: hero, the woods in pictures, the wood wall composed on the spot, mirrors bought on the spot with their frames and lights in pictures, neon, the atelier, the rest, reviews; the footer closes it (CON-448). The rest slides up over the pinned hero like a curtain. */
export async function Home({ lang }: { lang: Locale }) {
  const [products, reviews, settings, own, film] = await Promise.all([getProducts(), getReviews(), getShopSettings(), getOwnReviews(), getHeroFilm()]);
  const from = mad(Math.min(...products.filter((p) => !onQuote(p)).map(minPrice)), lang);
  const c = shopCopy[lang].home;
  const mirrors = products.filter((p) => p.category === "miroirs" && !onQuote(p)).slice(0, 4);
  return (
    <>
      <Hero lang={lang} from={from} film={HERO_FILMS[film]} />
      <div className="curtain" data-home-motion="">
        <WoodLooks lang={lang} />
        <WoodWall lang={lang} />
        <BeforeAfter lang={lang} pairs={["salon"]} />
        <div className="wrap home-wood-link">
          <Btn href={`/${lang}/catalogue/bois`}>{lang === "fr" ? "Voir le catalogue de boiserie" : "Browse the woodwork catalogue"}</Btn>
        </div>
        {mirrors.length > 0 && (
          <section className="home-mirrors" id="miroirs" aria-labelledby="mir-h">
            <div className="wrap home-head"><Title id="mir-h" lines={[c.mirrors.h2]} align="center" /></div>
            <MirrorShelf mirrors={mirrors} lang={lang} words={c.mirrors.shelf} />
            <MirrorLooks lang={lang} studio={studioLooks(lang)} />
          </section>
        )}
        <Studio3D lang={lang} />
        <NeonBand lang={lang} words={c.neon} />
        <More lang={lang} label={c.more} />
        <Atelier lang={lang} promise={settings.promise} />
        <Reviews lang={lang} reviews={reviews} own={own} />
      </div>
    </>
  );
}
