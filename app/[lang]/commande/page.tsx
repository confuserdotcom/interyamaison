import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Checkout } from "@/components/shop/Checkout";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { getShopSettings } from "@/lib/shop/data";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return { title: `${shopCopy[isLocale(lang) ? lang : "fr"].checkout.title} — Interya`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [s, b] = await Promise.all([getShopSettings(), getBusiness()]);
  return (
    <Shell lang={lang} path="/commande" advisor={false}>
      <div className="wrap page-pad">
        <h1 className="caps">{shopCopy[lang].checkout.title}</h1>
        <Checkout lang={lang} s={s} whatsapp={whatsappLink(b, lang === "fr" ? "Bonjour, je veux commander :" : "Hello, I would like to order:")} />
      </div>
    </Shell>
  );
}
