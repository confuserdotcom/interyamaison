import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Sw } from "@/components/home/em";
import { Shell, isLocale } from "@/components/shop/Shell";
import { ArrowLink, Eyebrow } from "@/components/shop/ui";
import { CATEGORIES } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/order";
import { defaultPiece } from "@/lib/shop/pieces";
import { DEFAULT_SPEC } from "@/lib/mirror";
import { mirrorEstimate, pieceEstimate } from "@/lib/shop/pricing";
import { seoMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string }> };

const C = {
  fr: { title: "Créer", h1: <>Créez votre <Sw>p</Sw>ièce</>, lede: "Choisissez ce que vous voulez faire fabriquer. Vous le voyez en 3D dans une pièce comme la vôtre, avec son prix, avant de commander.", start: "Commencer", from: "dès", photo: "Vous avez déjà une image ?", photoCta: "Partir d’une photo ou d’un dessin" },
  en: { title: "Create", h1: <>Design your <Sw>p</Sw>iece</>, lede: "Pick what you want made. You see it in 3D in a room like yours, with its price, before you order.", start: "Start", from: "from", photo: "Already have an image?", photoCta: "Start from a photo or drawing" },
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  return seoMeta({ lang: l, path: "/creer", title: `${C[l].title} — Interya`, description: C[l].lede });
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
      <div className="wrap page-pad">
        <header className="ed-head">
          <Eyebrow>{c.title}</Eyebrow>
          <h1 className="caps">{c.h1}</h1>
          <p className="lede">{c.lede}</p>
        </header>
        <ol className="create-grid">
          {items.map(({ cat, k, href, from }, i) => (
            <li key={k}>
              <a href={href} className="create-card">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cat.cover.src} alt="" width={cat.cover.w} height={cat.cover.h} loading={i < 2 ? "eager" : "lazy"} />
                <span className="cat-n">{String(i + 1).padStart(2, "0")}</span>
                <span className="cat-name">{types[k]}</span>
                <span className="cat-line">{cat.line[lang]}</span>
                <span className="create-from">{c.from} {mad(from, lang)} · {c.start} →</span>
              </a>
            </li>
          ))}
        </ol>
        <aside className="shop-custom">
          <p className="caps-s">{c.photo}</p>
          <ArrowLink href={`/${lang}/photo`}>{c.photoCta}</ArrowLink>
        </aside>
      </div>
    </Shell>
  );
}
