import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FindOrder } from "@/components/shop/FindOrder";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return { title: `${shopCopy[lang].find.title} | Interya`, robots: { index: false, follow: false } };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const b = await getBusiness(), c = shopCopy[lang].find;
  return (
    <Shell lang={lang} path="/commande/retrouver" advisor={false}>
      <div className="wrap buy-page find-order">
        <h1>{c.title}</h1>
        <p className="lede">{c.lede}</p>
        <FindOrder lang={lang} whatsapp={whatsappLink(b, lang === "fr" ? "Bonjour, je cherche ma commande :" : "Hello, I am looking for my order:")} />
      </div>
    </Shell>
  );
}
