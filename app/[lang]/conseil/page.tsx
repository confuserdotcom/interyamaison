import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Guide } from "@/components/shop/Guide";
import { Shell, isLocale } from "@/components/shop/Shell";
import { roomSlugs } from "@/lib/roomPages";
import { ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts, getPromotions } from "@/lib/shop/data";
import { phasedPrices } from "@/lib/shop/phased";
import { priced } from "@/lib/shop/pricing";
import { seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const l = lang;
  return seoMeta({ lang: l, path: "/conseil", ...pageSeo.conseil[l] });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = shopCopy[lang].guide;
  const [products, promotions] = await Promise.all([getProducts(), getPromotions()]);
  // prices worked out here, per promotion phase: the guide runs in the browser without priceFor (CON-352)
  const items = products.map((p) => ({
    slug: p.slug, name: p.name, kind: p.kind[lang], prices: phasedPrices(priced(p), promotions), sizes: p.variants.length,
    min: minPrice(p), category: p.category, rooms: p.rooms, image: p.images[0].src, featured: !!p.featured,
  }));
  const rooms = roomSlugs.map((r) => [r, ROOM_LABELS[r][lang]] as [string, string]);
  return (
    <Shell lang={lang} path="/conseil">
      <div className="wrap guide-page">
        <header className="cat-head">
          <h1>{t.h1}</h1>
          <p className="lede">{t.lede}</p>
        </header>
        <Guide lang={lang} items={items} rooms={rooms} />
      </div>
    </Shell>
  );
}
