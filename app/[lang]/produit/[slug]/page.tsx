import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/shop/BuyBox";
import { Gallery } from "@/components/shop/Gallery";
import { Btn } from "@/components/site/Btn";
import { Shell, isLocale } from "@/components/shop/Shell";
import { ProductCard, Stars, TrustList } from "@/components/shop/ui";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { SEED_PRODUCTS, category } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProduct, getProducts, getReviews, getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/order";
import { SITE_URL } from "@/lib/site";
import { seoMeta } from "@/lib/seo";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const generateStaticParams = () => SEED_PRODUCTS.map((p) => ({ slug: p.slug }));
export const dynamicParams = true;
export const revalidate = 600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const l = isLocale(lang) ? lang : "fr";
  const p = await getProduct(slug);
  if (!p) return {};
  const im = p.images[0];
  return seoMeta({
    lang: l, path: `/produit/${p.slug}`, title: `${p.name} — ${p.kind[l]} | Interya`, description: p.description[l],
    photo: { src: im.src, w: im.w, h: im.h, alt: im.alt },
  });
}

export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const p = await getProduct(slug);
  if (!p) notFound();
  const t = shopCopy[lang];
  const [all, settings, b, { reviews, sample }] = await Promise.all([getProducts(), getShopSettings(), getBusiness(), getReviews()]);
  const cat = category(p.category);
  const similar = all.filter((x) => x.slug !== p.slug && (x.category === p.category || x.rooms.some((r) => p.rooms.includes(r)))).slice(0, 3);
  const mine = reviews.filter((r) => r.product === p.slug);
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour, une question sur" : "Hello, a question about");
  const home = `/${lang}`;
  const custom = p.madeToOrder;

  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: `${p.name} — ${p.kind[lang]}`, description: p.description[lang],
    image: p.images.map((i) => `${SITE_URL}${i.src}`), brand: { "@type": "Brand", name: "Interya" }, sku: p.slug,
    offers: p.variants.map((v) => ({ "@type": "Offer", name: v.label[lang], price: v.price, priceCurrency: "MAD", availability: "https://schema.org/InStock", url: `${SITE_URL}${home}/produit/${p.slug}` })),
    ...(mine.length && !sample ? { aggregateRating: { "@type": "AggregateRating", ratingValue: (mine.reduce((n, r) => n + r.rating, 0) / mine.length).toFixed(1), reviewCount: mine.length } } : {}),
  };

  return (
    <Shell lang={lang} path={`/produit/${p.slug}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <nav className="wrap crumbs" aria-label={lang === "fr" ? "Fil d’Ariane" : "Breadcrumb"}>
        <a href={`${home}/catalogue`}>{t.product.back}</a>
        {cat && <><span aria-hidden="true">/</span><a href={`${home}/catalogue/${cat.id}`}>{cat.name[lang]}</a></>}
      </nav>

      <div className="wrap grid product">
        <Gallery images={p.images} lang={lang} slug={p.slug} />
        <div className="product-info">
          <header className="product-head">
            <h1>{p.name}</h1>
            <p className="product-kind">{p.kind[lang]}{p.collection ? `, ${p.collection[lang]}` : ""}</p>
          </header>
          <BuyBox p={p} lang={lang} whatsapp={wa} />
        </div>
      </div>

      <div className="wrap grid product-details">
        <div className="product-trust"><TrustList lang={lang} s={settings} custom={custom} /></div>
        <div className="acc">
            <details open>
              <summary>{t.product.tabs.description}</summary>
              <p>{p.description[lang]}</p>
              <p className="note">{t.product.bespoke} <a className="link" href={`${home}/creer`}>{t.product.bespokeCta}</a></p>
            </details>
            <details>
              <summary>{t.product.tabs.dims}</summary>
              <ul>{p.variants.map((v) => <li key={v.id}>{v.dims[lang]} — {mad(v.price, lang)}</li>)}</ul>
            </details>
            <details>
              <summary>{t.product.tabs.materials}</summary>
              <ul>{p.materials.map((m) => <li key={m.fr}>{m[lang]}</li>)}</ul>
            </details>
            <details>
              <summary>{t.product.tabs.delivery}</summary>
              <p>{t.product.lead(p.leadDays[0], p.leadDays[1])}.</p>
              <ul>{settings.zones.map((z) => <li key={z.id}>{z.name[lang]} — {z.id === "abroad" ? t.cart.quoted : z.price ? mad(z.price, lang) : t.cart.free}</li>)}</ul>
              {p.fragile && <p className="note">{lang === "fr" ? `Verre : emballage renforcé, +${mad(settings.fragileExtra)} hors Oujda.` : `Glass: reinforced packing, +${mad(settings.fragileExtra, lang)} outside Oujda.`}</p>}
            </details>
            <details>
              <summary>{t.product.tabs.payment}</summary>
              <ul>{(Object.keys(t.pay) as (keyof typeof t.pay)[]).filter((k) => settings.payments[k]).map((k) => <li key={k}><b>{t.pay[k].t}</b> — {t.pay[k].d}</li>)}</ul>
              {custom && <p className="note">{t.trust.deposit(Math.round(settings.depositPct * 100))}.</p>}
            </details>
            <details>
              <summary>{t.product.tabs.care}</summary>
              <p>{t.product.care}</p>
            </details>
        </div>
      </div>

      {(mine.length > 0 || reviews.length > 0) && (
        <section className="wrap product-more product-reviews">
          <h2>{t.product.reviews}</h2>
          <div className="review-row">
            {(mine.length ? mine : reviews.slice(0, 3)).map((r) => (
              <figure key={r.author + r.body.slice(0, 8)} className="review">
                <blockquote>“{r.body}”</blockquote>
                <figcaption>{r.author}{r.city ? `, ${r.city}` : ""} <Stars n={r.rating} label={`${r.rating} / 5`} /></figcaption>
              </figure>
            ))}
          </div>
          {sample && <p className="note">{t.product.sampleReviews}</p>}
        </section>
      )}

      {similar.length > 0 && (
        <section className="wrap product-more">
          <div className="product-more-head">
            <h2>{t.product.similar}</h2>
            <Btn variant="text" href={`${home}/catalogue`}>{t.product.back}</Btn>
          </div>
          <div className="cgrid">{similar.map((x) => <ProductCard key={x.slug} p={x} lang={lang} />)}</div>
        </section>
      )}
    </Shell>
  );
}
