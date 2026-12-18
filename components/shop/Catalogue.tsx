import Link from "next/link";
import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { PHOTOS } from "@/lib/photos";
import { roomSlugs } from "@/lib/roomPages";
import { CATEGORIES, type CategoryId, ROOM_LABELS, minPrice } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { getProducts, getPromotions, getShopSettings } from "@/lib/shop/data";
import { categoryFacts, categorySeo } from "@/lib/seoCopy";
import { FaqBlock } from "@/components/site/FaqBlock";
import { breadcrumbLd, itemListLd, ldJson } from "@/lib/ld";
import type { Locale } from "@/lib/site";
import { FilterSheet } from "./FilterSheet";
import { ProductCard } from "./ProductCard";
import { ArrowLink } from "./ui";

const extra = {
  fr: { empty: "Rien dans cette combinaison", clear: "Effacer les filtres", filters: "Filtres", see: "Voir", close: "Fermer les filtres" },
  en: { empty: "Nothing in this combination", clear: "Clear filters", filters: "Filters", see: "See", close: "Close the filters" },
};

export async function Catalogue({ lang, cat, room, budget }: { lang: Locale; cat: CategoryId | null; room?: string; budget?: string }) {
  const t = shopCopy[lang];
  const x = extra[lang];
  const home = `/${lang}`;
  const [all, settings, promotions] = await Promise.all([getProducts(), getShopSettings(), getPromotions()]);
  // the category in words, with its from price, lead time and delivery, and its questions (CON-283)
  const seo = cat ? categorySeo(cat, categoryFacts(cat, all, promotions.length ? { promotions, now: new Date() } : undefined), settings, lang) : null;
  const [lo, hi] = (budget ?? "").split("-").map((n) => (n ? Number(n) : null));
  const list = all.filter((p) =>
    (!cat || p.category === cat) &&
    (!room || p.rooms.includes(room as never)) &&
    (lo == null || minPrice(p) >= lo) && (hi == null || minPrice(p) < hi));
  const here = cat ? CATEGORIES.find((c) => c.id === cat)! : null;
  const cover = here?.cover ?? PHOTOS.hero;
  const base = cat ? `${home}/catalogue/${cat}` : `${home}/catalogue`;
  const filtered = Boolean(room || budget);
  // every chip is a link: the same query with its own parameter toggled, the other one kept
  const qs = (patch: Record<string, string | undefined>) => {
    const q = new URLSearchParams();
    const next = { room, budget, ...patch };
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v);
    const s = q.toString();
    return s ? `?${s}` : "";
  };
  const chip = (key: "room" | "budget", value: string, label: string) => {
    const on = (key === "room" ? room : budget) === value;
    return (
      <Link key={value} className="chip" href={`${base}${qs({ [key]: on ? undefined : value })}`} scroll={false} aria-current={on ? "true" : undefined}>
        {label}
      </Link>
    );
  };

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
          <Pic src={cover.src} alt="" w={cover.w} h={cover.h} sizes="100vw" priority />
        </span>
        <span className="cat-hero-scrim" aria-hidden="true" />
        <div className="wrap cat-hero-in">
          <Title as="h1" lines={[here ? here.name[lang] : t.shop.title]} eyebrow={here ? t.shop.title : "Interya"} tone="light" />
          <p className="lede">{here ? here.line[lang] : t.shop.lede}</p>
        </div>
      </header>

      <div className="cat-bar">
        <nav className="wrap cat-tabs" aria-label={t.shop.title}>
        <ul>
          <li><Link href={`${home}/catalogue${qs({})}`} scroll={false} aria-current={!cat ? "page" : undefined}>{t.shop.all}<sup>{all.length}</sup></Link></li>
          {CATEGORIES.map((c) => (
            <li key={c.id}>
              <Link href={`${home}/catalogue/${c.id}${qs({})}`} scroll={false} aria-current={cat === c.id ? "page" : undefined}>
                {c.name[lang]}<sup>{all.filter((p) => p.category === c.id).length}</sup>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      </div>

      <section className="wrap cat-filters" aria-label={x.filters}>
        <FilterSheet label={x.filters} active={[room, budget].filter(Boolean).length} done={`${x.see} ${t.shop.count(list.length)}`} close={x.close}>
          <div className="cat-group">
            <span className="tag">{t.shop.room}</span>
            <div className="chips">{roomSlugs.map((r) => chip("room", r, ROOM_LABELS[r][lang]))}</div>
          </div>
          <div className="cat-group">
            <span className="tag">{t.shop.budget}</span>
            <div className="chips">{t.shop.budgets.filter(([v]) => v).map(([v, l]) => chip("budget", v, l))}</div>
          </div>
        </FilterSheet>
        <div className="cat-count">
          <p aria-live="polite">{t.shop.count(list.length)}</p>
          {filtered && <Link className="link" href={base} scroll={false}>{x.clear}</Link>}
        </div>
      </section>

      <section className="wrap cat-list">
        {list.length ? (
          <div className="cgrid">
            {list.map((p, i) => <ProductCard key={p.slug} p={p} lang={lang} priority={i < 3} index={i} />)}
          </div>
        ) : (
          <div className="cat-empty">
            <p className="h2">{x.empty}</p>
            <div className="row-links">
              <Link className="btn btn--secondary" href={base} scroll={false}>{x.clear}</Link>
              <ArrowLink href={`${home}/creer`}>{t.shop.customCta}</ArrowLink>
            </div>
          </div>
        )}
      </section>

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
