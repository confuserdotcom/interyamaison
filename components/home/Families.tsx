import Link from "next/link";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { CATEGORIES, type Product, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { mad } from "@/lib/shop/order";
import type { Locale } from "@/lib/site";

/**
 * The six families as arch tiles. A 2-column grid by default (phones, reduced motion);
 * html.motion-desktop turns the track into one row that the pinned scene slides sideways.
 */
export function Families({ lang, products }: { lang: Locale; products: Product[] }) {
  const c = shopCopy[lang].home.families;
  const tiles = CATEGORIES.map((cat) => {
    const own = products.filter((p) => p.category === cat.id);
    // neon, wood and wallpaper only have drawings as covers for now: show their first piece instead
    const img = cat.cover.src.endsWith(".svg") && own[0] ? own[0].images[0] : cat.cover;
    const from = own.length ? Math.min(...own.map(minPrice)) : null;
    return { cat, img, from };
  });
  return (
    <section className="home-families" data-scene="families" aria-labelledby="fam-h">
      <div className="scene-pin">
        <div className="wrap home-head">
          <h2 id="fam-h">{c.h2}</h2>
          <Btn href={`/${lang}/catalogue`} variant="text">{c.all}</Btn>
        </div>
        <div className="wrap">
          <ul className="families-track">
            {tiles.map(({ cat, img, from }) => (
              <li key={cat.id}>
                <Link href={`/${lang}/catalogue/${cat.id}`} className="fam" data-cursor="drag">
                  <Pic src={img.src} alt="" w={img.w} h={img.h} shape="arch" sizes="(min-width:1025px) 24vw, 45vw" />
                  <span className="fam-name">{cat.name[lang]}</span>
                  {from !== null && <span className="fam-from">{c.from(mad(from, lang))}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
