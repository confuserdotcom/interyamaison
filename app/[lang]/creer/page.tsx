import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { em } from "@/components/home/em";
import { Pic } from "@/components/site/Pic";
import { Btn } from "@/components/site/Btn";
import { Shell, isLocale } from "@/components/shop/Shell";
import { CATEGORIES } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/money";
import { defaultPiece } from "@/lib/shop/pieces";
import { DEFAULT_SPEC } from "@/lib/mirror";
import { mirrorEstimate, pieceEstimate } from "@/lib/shop/pricing";
import { seoMeta } from "@/lib/seo";
import { createSeo } from "@/lib/seoCopy";
import { FaqBlock } from "@/components/site/FaqBlock";

type Props = { params: Promise<{ lang: string }> };

const C = {
  fr: { title: "Créer", h1: "Créez votre *pièce*", lede: "Choisissez ce que vous voulez faire fabriquer. Vous le voyez en 3D dans une pièce comme la vôtre, avec son prix, avant de commander.", start: "Commencer", from: "dès", photo: "Vous avez déjà une image ?", photoCta: "Partir d’une photo ou d’un dessin" },
  en: { title: "Create", h1: "Design your *piece*", lede: "Pick what you want made. You see it in 3D in a room like yours, with its price, before you order.", start: "Start", from: "from", photo: "Already have an image?", photoCta: "Start from a photo or drawing" },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  return seoMeta({ lang: l, path: "/creer", title: createSeo[l].title, description: createSeo[l].description });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const c = C[lang];
  const s = await getShopSettings();
  const types = shopCopy[lang].studio.types;
  const items = CATEGORIES.filter((x) => x.config).map((cat) => {
    const k = cat.config!;
    const e = k === "mirror" ? mirrorEstimate({ ...DEFAULT_SPEC, width: 50, height: 70, frame: "none" }, s.rates) : pieceEstimate({ ...defaultPiece(k), ...(k === "neon" ? { width: 40, text: "love" } : k === "art" ? { width: 40, height: 50, frame: "none" } : k === "wood" ? { width: 60, height: 120 } : { area: 4 }) } as never, s.rates);
    return { cat, k, href: `/${lang}/configurateur${k === "mirror" ? "" : `?type=${k}`}`, from: e.price };
  });
  return (
    <Shell lang={lang} path="/creer">
      <div className="wrap create-page">
        <header className="cat-head">
          <h1>{em(c.h1)}</h1>
          <p className="lede">{c.lede}</p>
        </header>
        <ol className="create-grid">
          {items.map(({ cat, k, href, from }, i) => (
            <li key={k}>
              <a href={href} className="create-card" data-cursor="view">
                <Pic src={cat.cover.src} alt="" w={cat.cover.w} h={cat.cover.h} sizes="(min-width:1025px) 20vw, 50vw" priority={i < 2} />
                <span className="tag">{String(i + 1).padStart(2, "0")}</span>
                <span className="create-name">{types[k]}</span>
                <span className="create-line">{cat.line[lang]}</span>
                <span className="create-from">{c.from} {mad(from, lang)} · {c.start} →</span>
              </a>
            </li>
          ))}
        </ol>
        <aside className="shop-custom">
          <p className="tag">{c.photo}</p>
          <Btn variant="secondary" href={`/${lang}/photo`}>{c.photoCta}</Btn>
        </aside>
      </div>
      {/* how creating works, and its questions, in words search and answer engines read (CON-283) */}
      <FaqBlock heading={lang === "fr" ? "Comment ça marche" : "How it works"} label={lang === "fr" ? "Comment ça marche et questions" : "How it works and questions"} about={[createSeo[lang].about]} faq={createSeo[lang].faq} />
    </Shell>
  );
}
