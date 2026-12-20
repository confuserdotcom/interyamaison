"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, type ReactNode, Suspense } from "react";
import { type Filterable, type Filters, keeps, withFilter } from "@/lib/shop/catalogFilter";
import { shopWords } from "@/lib/shop/copy/shop";
import type { Locale } from "@/lib/site";
import { FilterSheet } from "./FilterSheet";

const extra = {
  fr: { empty: "Rien dans cette combinaison", clear: "Effacer les filtres", filters: "Filtres", see: "Voir", close: "Fermer les filtres" },
  en: { empty: "Nothing in this combination", clear: "Clear filters", filters: "Filters", see: "See", close: "Close the filters" },
};

export type Tab = { href: string; label: string; n: number; current: boolean };
export type Item = Filterable & { slug: string };

type Props = {
  lang: Locale;
  /** this page's address, without filters: /fr/catalogue or /fr/catalogue/<category> */
  base: string;
  tabs: Tab[];
  rooms: { value: string; label: string }[];
  /** the pieces in this category, in order, and their cards drawn on the server */
  items: Item[];
  cards: ReactNode[];
  /** the link under "nothing in this combination", drawn on the server */
  emptyCta: ReactNode;
};

/**
 * The catalogue's tabs, filters and list (CON-356). The page is built once and cached, like the
 * home and product pages, so a click on "Catalogue" cross-fades straight into it; the filters
 * are applied here, from the address. Picking one rewrites the address in place (no page
 * change, no fade), so a filtered list can still be shared or bookmarked. Without the address
 * yet (the page as built, before it reaches the browser) every piece shows.
 */
export function CatalogueBody(props: Props) {
  return (
    <Suspense fallback={<Body {...props} f={{}} />}>
      <FromAddress {...props} />
    </Suspense>
  );
}

function FromAddress(props: Props) {
  const q = useSearchParams();
  return <Body {...props} f={{ room: q.get("room") ?? undefined, budget: q.get("budget") ?? undefined }} />;
}

/** a link that changes the filters in place: the address is rewritten, the page stays */
function FilterLink({ href, className, current, children }: { href: string; className?: string; current?: boolean; children: ReactNode }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    // Next keeps useSearchParams in step with the history API
    window.history.pushState(null, "", href);
  };
  return <a className={className} href={href} onClick={go} aria-current={current ? "true" : undefined}>{children}</a>;
}

function Body({ lang, base, tabs, rooms, items, cards, emptyCta, f }: Props & { f: Filters }) {
  const t = shopWords[lang];
  const x = extra[lang];
  const shown = items.map((it, i) => (keeps(it, f) ? i : -1)).filter((i) => i >= 0);
  const filtered = Boolean(f.room || f.budget);
  const qs = withFilter(f, {});
  const chip = (key: keyof Filters, value: string, label: string) => {
    const on = f[key] === value;
    return <FilterLink key={value} className="chip" href={`${base}${withFilter(f, { [key]: on ? undefined : value })}`} current={on}>{label}</FilterLink>;
  };

  return (
    <>
      <div className="cat-bar">
        <nav className="wrap cat-tabs" aria-label={t.title}>
          <ul>
            {tabs.map((tab) => (
              <li key={tab.href}>
                <Link href={`${tab.href}${qs}`} scroll={false} aria-current={tab.current ? "page" : undefined}>
                  {tab.label}<sup>{tab.n}</sup>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <section className="wrap cat-filters" aria-label={x.filters}>
        <FilterSheet label={x.filters} active={[f.room, f.budget].filter(Boolean).length} done={`${x.see} ${t.count(shown.length)}`} close={x.close}>
          <div className="cat-group">
            <span className="tag">{t.room}</span>
            <div className="chips">{rooms.map((r) => chip("room", r.value, r.label))}</div>
          </div>
          <div className="cat-group">
            <span className="tag">{t.budget}</span>
            <div className="chips">{t.budgets.filter(([v]) => v).map(([v, l]) => chip("budget", v, l))}</div>
          </div>
        </FilterSheet>
        <div className="cat-count">
          <p aria-live="polite">{t.count(shown.length)}</p>
          {filtered && <FilterLink className="link" href={base}>{x.clear}</FilterLink>}
        </div>
      </section>

      <section className="wrap cat-list">
        {shown.length ? (
          <div className="cgrid">{shown.map((i) => cards[i])}</div>
        ) : (
          <div className="cat-empty">
            <p className="h2">{x.empty}</p>
            <div className="row-links">
              <FilterLink className="btn btn--secondary" href={base}>{x.clear}</FilterLink>
              {emptyCta}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
