import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Checkout } from "@/components/shop/Checkout";
import { FreshPrices } from "@/components/shop/FreshPrices";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { getCatalogue, getShopSettings } from "@/lib/shop/data";
import { slotLine } from "@/lib/shop/nextSlot";
import { priced } from "@/lib/shop/pricing";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return { title: `${shopCopy[lang].checkout.title} — Interya`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [s, b, { products, unreadable }] = await Promise.all([getShopSettings(), getBusiness(), getCatalogue()]);
  return (
    <Shell lang={lang} path="/commande" advisor={false}>
      <div className="wrap buy-page">
        <h1>{shopCopy[lang].checkout.title}</h1>
        <FreshPrices />
        <Checkout lang={lang} s={s} products={products.map(priced)} unreadable={unreadable} whatsapp={whatsappLink(b, lang === "fr" ? "Bonjour, je veux commander :" : "Hello, I would like to order:")} phone={b.phones[0] ?? null} slot={slotLine(s.slot, lang, new Date(), true)} />
      </div>
    </Shell>
  );
}
