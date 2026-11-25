import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Guide } from "@/components/shop/Guide";
import { Shell, isLocale } from "@/components/shop/Shell";
import { Eyebrow } from "@/components/shop/ui";
import { roomSlugs } from "@/lib/roomPages";
import { ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts } from "@/lib/shop/data";
import { mad } from "@/lib/shop/order";
import { seoMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  return seoMeta({ lang: l, path: "/conseil", title: `${shopCopy[l].guide.title} — Interya`, description: shopCopy[l].guide.lede });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = shopCopy[lang].guide;
  const products = await getProducts();
  const items = products.map((p) => ({
    slug: p.slug, name: p.name, kind: p.kind[lang], price: `${p.variants.length > 1 ? `${shopCopy[lang].shop.from} ` : ""}${mad(minPrice(p), lang)}`,
    min: minPrice(p), category: p.category, rooms: p.rooms, image: p.images[0].src, featured: !!p.featured,
  }));
  const rooms = roomSlugs.map((r) => [r, ROOM_LABELS[r][lang]] as [string, string]);
  return (
    <Shell lang={lang} path="/conseil">
      <div className="wrap page-pad">
        <header className="ed-head">
          <Eyebrow>{t.title}</Eyebrow>
          <h1 className="caps">{t.h1}</h1>
          <p className="lede">{t.lede}</p>
        </header>
        <Guide lang={lang} items={items} rooms={rooms} />
      </div>
    </Shell>
  );
}
