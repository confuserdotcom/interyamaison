import { Title } from "@/components/site/Title";
import { Btn } from "@/components/site/Btn";
import { ProductCard } from "@/components/shop/ProductCard";
import type { Product } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

/** Four pieces with their prices, the same card as the catalogue. */
export function BestSellers({ lang, products }: { lang: Locale; products: Product[] }) {
  const c = shopCopy[lang].home.best;
  const featured = products.filter((p) => p.featured);
  const picks = (featured.length >= 4 ? featured : products).slice(0, 4);
  return (
    <section className="home-best" aria-labelledby="best-h">
      <div className="wrap home-head">
        <Title id="best-h" eyebrow={c.eyebrow} lines={[c.h2]} />
        <Btn href={`/${lang}/catalogue`} variant="text">{c.all}</Btn>
      </div>
      <div className="wrap home-best-grid">
        {picks.map((p) => <ProductCard key={p.slug} p={p} lang={lang} />)}
      </div>
    </section>
  );
}
