import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { coverPhoto } from "@/lib/shop/arrival";
import { roomSlugs } from "@/lib/roomPages";
import { CATEGORIES, type CategoryId, ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import { categoryFacts, categorySeo } from "@/lib/seoCopy";
import { FaqBlock } from "@/components/site/FaqBlock";
import { breadcrumbLd, itemListLd, ldJson } from "@/lib/ld";
import type { Locale } from "@/lib/site";
import { CatalogueBody } from "./CatalogueBody";
import { ProductCard } from "./ProductCard";
import { CatFilm } from "./CatFilm";
import { CatOpening, type WallTile } from "./CatOpening";
import { OPENING_SCRIPT } from "@/lib/shop/opening";
import { RecentlySeen } from "./RecentlySeen";
import { ArrowLink } from "./ui";

/**
 * A catalogue page: the whole category, built once and cached (CON-356). The filters are applied
 * in the browser (CatalogueBody), from the address.
 */
export async function Catalogue({ lang, cat }: { lang: Locale; cat: CategoryId | null }) {
  const t = shopCopy[lang];
  const home = `/${lang}`;
  const [all, settings, promotions] = await Promise.all([getProducts(), getShopSettings(), getPromotions()]);
  // the category in words, with its from price, lead time and delivery, and its questions (CON-283)
  const seo = cat ? categorySeo(cat, categoryFacts(cat, all, promotions.length ? { promotions, now: new Date() } : undefined), settings, lang) : null;
  const list = all.filter((p) => !cat || p.category === cat);
  const here = cat ? CATEGORIES.find((c) => c.id === cat)! : null;
  const cover = coverPhoto(cat);
  const base = cat ? `${home}/catalogue/${cat}` : `${home}/catalogue`;
  // the product wall's photos (CON-369): the pieces listed here, repeated to fill three rows on a small category
  const own = list.map((p) => ({ slug: p.slug, name: p.name, href: `${home}/produit/${p.slug}`, src: p.images[0].src, w: p.images[0].w, h: p.images[0].h, bg: p.images[0].bg }));
  const tiles: WallTile[] = own.length ? Array.from({ length: Math.max(own.length, 18) }, (_, i) => own[i % own.length]) : [];
  return (
    <div className="cat-page">
      {/* the category's place in the site and the pieces it lists, for search results (CON-206) */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson([
        breadcrumbLd([
          { name: "Interya", path: home },
          { name: t.nav.shop, path: `${home}/catalogue` },
          ...(here ? [{ name: here.name[lang], path: base }] : []),
        ]),
        itemListLd(here?.name[lang] ?? t.nav.shop, list.map((p) => ({ name: p.name, path: `${home}/produit/${p.slug}` }))),
      ]) }} />
      <header className="cat-hero">
        <span className="cat-hero-pic" data-parallax="0.15">
          <Pic src={cover.src} alt="" w={cover.w} h={cover.h} sizes={cover.sizes} priority />
          {/* the main catalogue opens on the film, over its own first frame (CON-369); categories keep their photo */}
          {!cat && <CatFilm />}
        </span>
        <span className="cat-hero-scrim" aria-hidden="true" />
        <div className="wrap cat-hero-in">
          <Title as="h1" lines={[here ? here.name[lang] : t.shop.title]} eyebrow={here ? t.shop.title : "Interya"} tone="light" signature />
          <p className="lede">{here ? here.line[lang] : t.shop.lede}</p>
        </div>
        {/* the opening the owner picks from (CON-369): marked before the first paint, drawn once live */}
        <script dangerouslySetInnerHTML={{ __html: OPENING_SCRIPT }} />
        <CatOpening tiles={tiles} lang={lang} />
      </header>

      <CatalogueBody
        lang={lang}
        base={base}
        tabs={[
          { href: `${home}/catalogue`, label: t.shop.all, n: all.length, current: !cat },
          ...CATEGORIES.map((c) => ({ href: `${home}/catalogue/${c.id}`, label: c.name[lang], n: all.filter((p) => p.category === c.id).length, current: cat === c.id })),
        ]}
        rooms={roomSlugs.map((r) => ({ value: r, label: ROOM_LABELS[r][lang] }))}
        items={list.map((p) => ({ slug: p.slug, rooms: p.rooms, min: minPrice(p) }))}
        cards={list.map((p, i) => <ProductCard key={p.slug} p={p} lang={lang} priority={i < 3} index={i} />)}
        emptyCta={<ArrowLink href={`${home}/creer`}>{t.shop.customCta}</ArrowLink>}
      />

      <RecentlySeen lang={lang} />

      {seo && here && (
        <FaqBlock
          heading={lang === "fr" ? `${here.name[lang]} : l’essentiel` : `${here.name[lang]}: the essentials`}
          label={lang === "fr" ? "À propos et questions" : "About and questions"}
          about={seo.intro}
          faq={seo.faq}
        />
      )}

      <aside className="wrap shop-custom">
        <p className="caps-s">{t.shop.custom}</p>
        <div className="row-links">
          <ArrowLink href={`${home}/creer`}>{t.shop.customCta}</ArrowLink>
          <ArrowLink href={`${home}/photo`}>{t.shop.photoCta}</ArrowLink>
        </div>
      </aside>
    </div>
  );
}
