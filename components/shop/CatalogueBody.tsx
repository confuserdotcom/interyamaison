"use client";

import Link from "@/components/site/Link";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, type ReactNode, Suspense, useSyncExternalStore } from "react";
import { type Filterable, type Filters, keeps, keptBySearch, withFilter } from "@/lib/shop/catalogFilter";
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
 * change, no fade), so a filtered list can still be shared or bookmarked. The page as built has
 * no address: it carries every piece, and a small script in it applies the link's filters before
 * the list is first drawn (`pre`), so a shared filtered link never shows the wrong pieces.
 */
export function CatalogueBody(props: Props) {
  return (
    <Suspense fallback={<Body {...props} f={{}} pre />}>
      <FromAddress {...props} />
    </Suspense>
  );
}

function FromAddress(props: Props) {
  const q = useSearchParams();
  const own = useSyncExternalStore(listen, picked, () => null);
  const s = own === null ? q : new URLSearchParams(own);
  return <Body {...props} f={{ room: s.get("room") ?? undefined, budget: s.get("budget") ?? undefined }} />;
}

/*
 * The filters picked here, kept apart from Next's router. Next keeps useSearchParams in step with
 * the history API, but inside a React transition, and the page's <ViewTransition> turns any
 * transition into a cross-fade: on a slow phone a chip faded the whole page, and a second tap
 * could land before the first had settled. So a pick (and back or forward between picks) is
 * read straight from the address and drawn at once. `last` is the address it was read from; on
 * any other address (a link into the catalogue, say) the router's view is the one to trust.
 */
let last: string | null = null;
const subs = new Set<() => void>();
const here = () => window.location.pathname + window.location.search;
function listen(cb: () => void) {
  const pop = () => { last = here(); cb(); };
  subs.add(cb);
  window.addEventListener("popstate", pop);
  return () => { subs.delete(cb); window.removeEventListener("popstate", pop); };
}
const picked = () => (last !== null && last === here() ? window.location.search : null);

/** a link that changes the filters in place: the address is rewritten, the page stays */
function FilterLink({ href, className, current, children }: { href: string; className?: string; current?: boolean; children: ReactNode }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState(null, "", href);
    last = here();
    subs.forEach((cb) => cb());
  };
  return <a className={className} href={href} onClick={go} aria-current={current ? "true" : undefined}>{children}</a>;
}

/**
 * The script the cached page runs as soon as its list is in the document, before the first frame:
 * the link's filters hide the pieces they leave out, set the count, the chips, the filter button
 * and the tabs. React then draws the same thing from the address and takes over.
 */
function preScript(items: Item[], counts: string[], label: string) {
  const data = JSON.stringify({ i: items.map((it) => ({ r: it.rooms, m: it.min })), c: counts, l: label });
  return `(function(){var d=${data.replace(/</g, "\\u003c")};var k=(${keptBySearch.toString()})(location.search,d.i);if(!k)return;` +
    `var g=document.getElementById("cat-grid");if(!g)return;var c=g.children;for(var i=0;i<c.length;i++)if(k.indexOf(i)<0)c[i].style.display="none";` +
    `var n=document.getElementById("cat-count");if(n)n.textContent=d.c[k.length];` +
    `if(!k.length){g.style.display="none";var e=document.getElementById("cat-empty");if(e)e.hidden=false;}` +
    `var q=new URLSearchParams(location.search),on=0;document.querySelectorAll(".cat-filters .chip").forEach(function(a){var h=new URL(a.href).searchParams;` +
    `if((h.get("room")&&h.get("room")===q.get("room"))||(h.get("budget")&&h.get("budget")===q.get("budget"))){a.setAttribute("aria-current","true");on++;}});` +
    `var b=document.querySelector(".fsheet-open");if(b&&on)b.textContent=d.l+" \u00b7 "+on;` +
    `document.querySelectorAll(".cat-tabs a").forEach(function(a){a.setAttribute("href",a.getAttribute("href").split("?")[0]+location.search);});})()`;
}

function Body({ lang, base, tabs, rooms, items, cards, emptyCta, f, pre = false }: Props & { f: Filters; pre?: boolean }) {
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
                <Link href={`${tab.href}${qs}`} scroll={false} data-keep-scroll aria-current={tab.current ? "page" : undefined}>
                  {tab.label}<sup>{tab.n}</sup>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <section className="wrap cat-filters" aria-label={x.filters}>
        <FilterSheet label={x.filters} active={[f.room, f.budget].filter(Boolean).length} done={shown.length ? `${x.see} ${t.count(shown.length)}` : x.close} close={x.close}>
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
          <p id={pre ? "cat-count" : undefined} aria-live="polite">{t.count(shown.length)}</p>
          {filtered && <FilterLink className="link" href={base}>{x.clear}</FilterLink>}
        </div>
      </section>

      <section className="wrap cat-list">
        {shown.length ? (
          <div className="cgrid" id={pre ? "cat-grid" : undefined}>{shown.map((i) => cards[i])}</div>
        ) : null}
        {(!shown.length || pre) && (
          <div className="cat-empty" id={pre ? "cat-empty" : undefined} hidden={pre && shown.length > 0}>
            <p className="h2">{x.empty}</p>
            <div className="row-links">
              <FilterLink className="btn btn--secondary" href={base}>{x.clear}</FilterLink>
              {emptyCta}
            </div>
          </div>
        )}
        {pre && <script dangerouslySetInnerHTML={{ __html: preScript(items, items.map((_, n) => t.count(n)).concat(t.count(items.length)), x.filters) }} />}
      </section>
    </>
  );
}
