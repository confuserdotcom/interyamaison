import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PhotoTool } from "@/components/shop/PhotoTool";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { seoMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  return seoMeta({ lang: l, path: "/photo", title: `${shopCopy[l].photo.title} — Interya`, description: shopCopy[l].photo.lede });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = shopCopy[lang].photo;
  const b = await getBusiness();
  const [a, mid, c] = t.h1;
  return (
    <Shell lang={lang} path="/photo">
      <div className="wrap photo-page">
        <header className="cat-head">
          <h1>{a}{mid}{c}</h1>
          <p className="lede">{t.lede}</p>
        </header>
        <PhotoTool lang={lang} whatsapp={whatsappLink(b, lang === "fr" ? "Bonjour, je vous envoie une photo d’une pièce que j’aimerais :" : "Hello, here is a photo of a piece I would like:")} />
      </div>
    </Shell>
  );
}
