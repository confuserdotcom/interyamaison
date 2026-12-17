import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { Shell, isLocale } from "@/components/shop/Shell";
import { Framed } from "@/components/studio/Framed";
import { Studio } from "@/components/studio/Studio";
import { getBusiness } from "@/lib/businessFacts";
import { getProducts, getShopSettings } from "@/lib/shop/data";
import { seoMeta } from "@/lib/seo";
import { dicts } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  const t = dicts[l];
  return seoMeta({ lang: l, path: "/configurateur", title: t.studio.title, description: t.studio.description });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [s, b, all] = await Promise.all([getShopSettings(), getBusiness(), getProducts()]);
  // only what the studio needs to price a piece opened from a product page
  const products = all.filter((p) => p.config).map((p) => ({ ...p, images: p.images.slice(0, 1), description: { fr: "", en: "" }, materials: [] }));
  // Every change in the studio rewrites the address, and Next.js turns that into a router update.
  // Without this boundary the layout's page transition would play on each of them: the whole page
  // fades for half a second and swallows the next click (CON-268). Inside it such updates do nothing;
  // leaving the studio still plays the page transition.
  return (
    <ViewTransition default="none" exit="page">
      <Shell lang={lang} path="/configurateur" className="studio-page" advisor={false}>
        <Framed />
        <Studio lang={lang} rates={s.rates} depositPct={s.depositPct} whatsapp={b.whatsapp} products={products} off={s.off} />
      </Shell>
    </ViewTransition>
  );
}
