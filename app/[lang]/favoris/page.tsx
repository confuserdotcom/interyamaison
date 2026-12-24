import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FavGrid } from "@/components/shop/FavGrid";
import { ProductCard } from "@/components/shop/ProductCard";
import { Shell, isLocale } from "@/components/shop/Shell";
import { shopCopy } from "@/lib/shop/copy";
import { getCatalogue } from "@/lib/shop/data";

type Props = { params: Promise<{ lang: string }> };

// a list that lives on the visitor's phone: nothing for a search engine to read
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return { title: `${shopCopy[lang].fav.title} — Interya`, robots: { index: false, follow: true } };
}

/**
 * « Mes favoris » (CON-389). The server draws every piece sold today with today's price; the browser
 * shows the ones kept on this phone. At today's catalogue size (under a hundred pieces) that is a
 * small page; past a few hundred, ask the server for the kept slugs instead.
 */
export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = shopCopy[lang].fav;
  const { products } = await getCatalogue();
  return (
    <Shell lang={lang} path="/favoris">
      <div className="wrap fav-page">
        <h1>{t.title}</h1>
        <p className="lede">{t.lede}</p>
        <FavGrid lang={lang} home={`/${lang}`} cards={products.map((p) => ({ slug: p.slug, card: <ProductCard p={p} lang={lang} /> }))} />
      </div>
    </Shell>
  );
}
