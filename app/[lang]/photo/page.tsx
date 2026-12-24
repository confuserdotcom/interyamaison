import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PhotoTool } from "@/components/shop/PhotoTool";
import { Shell, isLocale } from "@/components/shop/Shell";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { seoMeta } from "@/lib/seo";
import { photoSeo } from "@/lib/seoCopy";
import { FaqBlock } from "@/components/site/FaqBlock";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const l = lang;
  return seoMeta({ lang: l, path: "/photo", title: photoSeo[l].title, description: photoSeo[l].description });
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
      {/* how it works, and its questions, in words search and answer engines read (CON-283) */}
      <FaqBlock heading={lang === "fr" ? "Comment ça marche" : "How it works"} label={lang === "fr" ? "Comment ça marche et questions" : "How it works and questions"} about={[photoSeo[lang].about]} faq={photoSeo[lang].faq} />
    </Shell>
  );
}
