import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AtelierClips } from "@/components/shop/AtelierClips";
import { BuyBox } from "@/components/shop/BuyBox";
import { SetParts } from "@/components/shop/SetParts";
import { CardPrice } from "@/components/shop/CardPrice";
import { Gallery } from "@/components/shop/Gallery";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { Shell, isLocale } from "@/components/shop/Shell";
import { ProductCard, TrustList } from "@/components/shop/ui";
import { ProductReviews, productRating } from "@/components/shop/ProductReviews";
import { getProductReviews } from "@/lib/publicReviews";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { category, onQuote } from "@/lib/shop/catalog";
import { SEED_PRODUCTS } from "@/lib/shop/seed";
import { shopCopy } from "@/lib/shop/copy";
import { getProduct, getProducts, getPromotions, getReviews, getShopSettings } from "@/lib/shop/data";
import { galleryFor } from "@/lib/shop/images";
import { mad } from "@/lib/shop/money";
import { lowestPrice, priced, studioQuery } from "@/lib/shop/pricing";
import { openingConfiguration } from "@/lib/shop/rules";
import { SITE_URL } from "@/lib/site";
import { breadcrumbLd, ldJson, productOffers } from "@/lib/ld";
import { seoMeta } from "@/lib/seo";
import { FavHeart } from "@/components/shop/FavHeart";
import { NextSlotNote } from "@/components/shop/NextSlotNote";
import { RecentlySeen, SeenMark } from "@/components/shop/RecentlySeen";
import { productDescription, productTitle } from "@/lib/seoCopy";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const generateStaticParams = () => SEED_PRODUCTS.map((p) => ({ slug: p.slug }));
export const dynamicParams = true;
export const revalidate = 600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const l = lang;
  const p = await getProduct(slug);
  if (!p) notFound();
  const im = p.images[0];
  // what buyers type leads the title; a short text gets the from price and lead time (CON-283)
  const promotions = await getPromotions();
  const from = lowestPrice(priced(p), undefined, promotions.length ? { promotions, now: new Date() } : undefined).unit;
  return seoMeta({
    lang: l, path: `/produit/${p.slug}`, title: productTitle(p, l), description: productDescription(p, from, l),
    photo: { src: im.src, w: im.w, h: im.h, alt: im.alt },
  });
}

export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const p = await getProduct(slug);
  if (!p) notFound();
  const t = shopCopy[lang];
  const slim = priced(p);
  const [all, settings, b, reviews, promotions, own] = await Promise.all([getProducts(), getShopSettings(), getBusiness(), getReviews(), getPromotions(), getProductReviews(p.slug)]);
  const cat = category(p.category);
  const similar = all.filter((x) => x.slug !== p.slug && (x.category === p.category || x.rooms.some((r) => p.rooms.includes(r)))).slice(0, 4);
  const mine = reviews.filter((r) => r.product === p.slug);
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour, une question sur" : "Hello, a question about");
  const home = `/${lang}`;
  const custom = p.madeToOrder;
  const abs = (src: string) => (src.startsWith("http") ? src : `${SITE_URL}${src}`);
  // what the buy box opens on: the gallery and the bands show its pictures only (ADR 0013)
  const opening = openingConfiguration(p);
  const shown = galleryFor(p.images, opening).images;
  // the editorial bands under the fold: the room shot and the close-up when the shot system made
  // them, otherwise the later photographs (never the first, which leads the gallery)
  const n = shown.length;
  const room = shown.find((im) => im.shot === "room") ?? (n >= 3 ? shown[n - 1] : undefined);
  const macro = shown.find((im) => im.shot === "macro" && im !== room) ?? (n >= 2 && shown[1] !== room ? shown[1] : undefined);

  const ld = {
    "@context": "https://schema.org", "@type": "Product", name: `${p.name} — ${p.kind[lang]}`, description: p.description[lang],
    image: p.images.map((i) => abs(i.src)), brand: { "@type": "Brand", name: "Interya" }, sku: p.slug,
    ...(cat ? { category: cat.name[lang] } : {}), material: p.materials.map((m) => m[lang]),
    // the price the buy box shows, promotion included, so Google sees no mismatch (CON-284)
    // a piece on quote has no price to publish
    ...(onQuote(p) ? {} : { offers: productOffers(slim, `${home}/produit/${p.slug}`, lang, promotions.length ? { promotions, now: new Date() } : undefined) }),
    // this product's reviews only, the clients' approved ones and the team's (CON-387)
    ...(productRating(own, mine) ? { aggregateRating: productRating(own, mine) } : {}),
  };

  // where the piece sits in the site, for search results (CON-206)
  const crumbs = breadcrumbLd([
    { name: "Interya", path: home },
    { name: shopCopy[lang].nav.shop, path: `${home}/catalogue` },
    ...(cat ? [{ name: cat.name[lang], path: `${home}/catalogue/${cat.id}` }] : []),
    { name: p.name, path: `${home}/produit/${p.slug}` },
  ]);

  const pct = (n: number) => Math.round(n * 1000) / 10;
  return (
    <Shell lang={lang} path={`/produit/${p.slug}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(crumbs) }} />
      <nav className="wrap crumbs" aria-label={lang === "fr" ? "Fil d’Ariane" : "Breadcrumb"}>
        <a href={`${home}/catalogue`}>{t.product.back}</a>
        {cat && <><span aria-hidden="true">/</span><a href={`${home}/catalogue/${cat.id}`}>{cat.name[lang]}</a></>}
      </nav>

      <div className="wrap grid product">
        <Gallery images={p.images} lang={lang} opening={opening} studio={studioQuery(p, opening.size, opening.finish, 1, opening.choices)} />
        <div className="product-info">
          <header className="product-head">
            <Title as="h1" lines={[p.name]} eyebrow={cat?.name[lang] ?? p.kind[lang]} signature />
            <p className="product-kind">{p.kind[lang]}{p.collection ? `, ${p.collection[lang]}` : ""}</p>
            <FavHeart slug={p.slug} name={p.name} lang={lang} big />
          </header>
          <SeenMark p={{ slug: p.slug, name: p.name, src: p.images[0].src, w: p.images[0].w, h: p.images[0].h }} />
          <BuyBox p={p} lang={lang} whatsapp={wa} hours={b.openingHours} rates={settings.rates} large={settings.large} />
          <SetParts p={p} rates={settings.rates} lang={lang} />
          {p.madeToOrder && !onQuote(p) && <NextSlotNote slot={settings.slot} lang={lang} />}
        </div>
      </div>
      <AtelierClips category={p.category} lang={lang} />

      {room && (
        <section className="pdp-room" aria-label={t.product.atHome}>
          <span className="pdp-room-pic" data-reveal="clip">
            <Pic src={room.src} alt={room.alt[lang]} w={room.w} h={room.h} sizes="(min-width:901px) 100vw, 92vw" bg={room.bg} />
          </span>
        </section>
      )}

      {macro && (
        <section className="wrap grid pdp-macro">
          <span className="pdp-macro-pic" data-reveal="clip">
            <Pic src={macro.src} alt={macro.alt[lang]} w={macro.w} h={macro.h} sizes="(min-width:901px) 45vw, 92vw" bg={macro.bg} />
          </span>
          <div className="pdp-macro-text stack">
            <Title lines={[t.product.upClose]} eyebrow={p.kind[lang]} />
            <p>{p.description[lang]}</p>
            <ul className="pdp-materials">{p.materials.map((m) => <li key={m.fr}>{m[lang]}</li>)}</ul>
          </div>
        </section>
      )}

      <div className="wrap pdp-details-head"><Title lines={[t.product.details]} /></div>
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
              <ul>{p.variants.map((v) => <li key={v.id}>{v.dims[lang]} — <CardPrice p={slim} variant={v.id} lang={lang} /></li>)}</ul>
            </details>
            <details>
              <summary>{t.product.tabs.materials}</summary>
              <ul>{p.materials.map((m) => <li key={m.fr}>{m[lang]}</li>)}</ul>
            </details>
            <details>
              <summary>{t.product.tabs.delivery}</summary>
              <p>{onQuote(p) ? t.product.ask.lead : `${t.product.lead(p.leadDays[0], p.leadDays[1])}.`}</p>
              <ul>{settings.zones.map((z) => <li key={z.id}>{z.name[lang]} — {z.id === "abroad" ? t.cart.quoted : z.price ? mad(z.price, lang) : t.cart.free}</li>)}</ul>
              {settings.large.pct > 0 && p.category !== "papier-peint" && <p className="note">{t.product.largeRule(settings.large.over, pct(settings.large.pct), settings.large.overMore, pct(settings.large.pctMore))}</p>}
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

      <ProductReviews lang={lang} title={t.product.reviews} own={own} mine={mine} others={reviews} />

      {similar.length > 0 && (
        <section className="wrap product-more">
          <div className="product-more-head">
            <Title lines={[t.product.similar]} />
            <Btn variant="text" href={`${home}/catalogue`}>{t.product.back}</Btn>
          </div>
          <div className="cgrid cgrid--4">{similar.map((x) => <ProductCard key={x.slug} p={x} lang={lang} />)}</div>
        </section>
      )}
      <RecentlySeen lang={lang} not={p.slug} />
    </Shell>
  );
}
