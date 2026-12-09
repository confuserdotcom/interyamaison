import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartView } from "@/components/shop/CartView";
import { Shell, isLocale } from "@/components/shop/Shell";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts, getShopSettings } from "@/lib/shop/data";
import { priced } from "@/lib/shop/pricing";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${shopCopy[isLocale(lang) ? lang : "fr"].cart.title} — Interya`, robots: { index: false, follow: true } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [products, s] = await Promise.all([getProducts(), getShopSettings()]);
  return (
    <Shell lang={lang} path="/panier">
      <div className="wrap buy-page">
        <h1>{shopCopy[lang].cart.title}</h1>
        <CartView lang={lang} products={products.map(priced)} rates={s.rates} />
      </div>
    </Shell>
  );
}
