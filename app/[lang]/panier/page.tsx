import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartView } from "@/components/shop/CartView";
import { FreshPrices } from "@/components/shop/FreshPrices";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { getCatalogue, getShopSettings } from "@/lib/shop/data";
import { priced } from "@/lib/shop/pricing";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return { title: `${shopCopy[lang].cart.title} — Interya`, robots: { index: false, follow: true } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ products, unreadable }, s, b] = await Promise.all([getCatalogue(), getShopSettings(), getBusiness()]);
  return (
    <Shell lang={lang} path="/panier">
      <div className="wrap buy-page">
        <h1>{shopCopy[lang].cart.title}</h1>
        <FreshPrices />
        <CartView
          lang={lang} products={products.map(priced)} rates={s.rates} delivery={{ zones: s.zones, fragileExtra: s.fragileExtra, large: s.large }} unreadable={unreadable}
          whatsapp={whatsappLink(b, lang === "fr" ? "Bonjour, je veux commander :" : "Hello, I would like to order:")}
        />
      </div>
    </Shell>
  );
}
