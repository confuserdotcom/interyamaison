import { CategoryIcon } from "./CategoryIcon";
import { ProductFilm } from "./ProductFilm";
import { Woodwork } from "@/components/looks/Woodwork";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { roomSlugs } from "@/lib/roomPages";
import { SHOWN_CATEGORIES, type CategoryId, ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { tonesOf } from "@/lib/shop/tones";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import { categoryFacts, categorySeo } from "@/lib/seoCopy";
import { FaqBlock } from "@/components/site/FaqBlock";
import { breadcrumbLd, itemListLd, ldJson } from "@/lib/ld";
import type { Locale } from "@/lib/site";
import { CatalogueBody } from "./CatalogueBody";
import { ProductCard } from "./ProductCard";
import { RecentlySeen } from "./RecentlySeen";
import { ArrowLink } from "./ui";

/**
 * A catalogue page: the whole category, built once and cached (CON-356). The filters are applied
 * in the browser (CatalogueBody), from the address. The shop's frame and the film behind the title
 * are not here: they stay while the category changes (app/[lang]/catalogue/layout.tsx, CON-425).
 */
export async function Catalogue({ lang, cat }: { lang: Locale; cat: CategoryId | null }) {
  const t = shopCopy[lang];
  const home = `/${lang}`;
  const [all, settings, promotions] = await Promise.all([getProducts(), getShopSettings(), getPromotions()]);
  // the category in words, with its from price, lead time and delivery, and its questions (CON-283)
  const seo = cat ? categorySeo(cat, categoryFacts(cat, all, promotions.length ? { promotions, now: new Date() } : undefined), settings, lang) : null;
  const list = all.filter((p) => !cat || p.category === cat);
  const here = cat ? SHOWN_CATEGORIES.find((c) => c.id === cat)! : null;
  const base = cat ? `${home}/catalogue/${cat}` : `${home}/catalogue`;
  return (
    <>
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
        {/* the film shows mirrors: another family opens on its own picture, laid over it */}
        {here && here.id !== "miroirs" && (
          <span className="cat-own" data-cover={here.id} aria-hidden="true">
            <Pic src={here.cover.src} alt="" w={here.cover.w} h={here.cover.h} sizes="100vw" priority />
            <ProductFilm key={here.id} id={here.id} />
            <span className="cat-hero-scrim" />
          </span>
        )}
        <div className="wrap cat-hero-in">
          <Title as="h1" lines={[here ? here.name[lang] : t.shop.title]} eyebrow={here ? t.shop.title : "Interya"} tone="light" signature />
          <p className="lede">{here ? here.line[lang] : t.shop.lede}</p>
          {cat === "bois" && <Btn variant="text" className="cat-hero-go" href="#entree">{lang === "fr" ? "Composer mon mur" : "Compose my wall"} <span aria-hidden="true">↓</span></Btn>}
        </div>
      </header>

      <div className="cat-rest">
        <CatalogueBody
          lang={lang}
          base={base}
          tabs={[
            { href: `${home}/catalogue`, label: t.shop.all, n: all.length, current: !cat, icon: <CategoryIcon id="all" /> },
            ...SHOWN_CATEGORIES.map((c) => ({ href: `${home}/catalogue/${c.id}`, label: c.name[lang], n: all.filter((p) => p.category === c.id).length, current: cat === c.id, icon: <CategoryIcon id={c.id} /> })),
          ]}
          rooms={roomSlugs.map((r) => ({ value: r, label: ROOM_LABELS[r][lang] }))}
          items={list.map((p) => ({ slug: p.slug, rooms: p.rooms, min: minPrice(p), tones: tonesOf(p) }))}
          cards={list.map((p, i) => <ProductCard key={p.slug} p={p} lang={lang} priority={i < 2} index={i} />)}
          emptyCta={<ArrowLink href={`${home}/creer`}>{t.shop.customCta}</ArrowLink>}
        />

        {/* the wall composed on the page, right after the list: a phone still shows pieces first (CON-370) */}
        {cat === "bois" && <Woodwork lang={lang} />}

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
    </>
  );
}
