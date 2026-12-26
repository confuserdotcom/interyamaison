"use client";

import Link from "@/components/site/Link";
import { ChevronDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { type MouseEvent, type ReactNode, Suspense, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useEarlyTaps } from "@/components/useEarlyTaps";
import { type Filterable, type Filters, keeps, keptBySearch, shownBy, withFilter } from "@/lib/shop/catalogFilter";
import { shopWords } from "@/lib/shop/copy/shop";
import { TONES } from "@/lib/shop/tones";
import type { Locale } from "@/lib/site";
import { FilterSheet } from "./FilterSheet";

const extra = {
  fr: { empty: "Rien dans cette combinaison", clear: "Effacer les filtres", filters: "Filtres", see: "Voir", close: "Fermer les filtres" },
  en: { empty: "Nothing in this combination", clear: "Clear filters", filters: "Filters", see: "See", close: "Close the filters" },
};

export type Tab = { href: string; label: string; n: number; current: boolean; /** a small picture of the family, drawn on the server */ pic?: ReactNode };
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
  const { items, cards, emptyCta, lang, base } = props;
  const t = shopWords[lang];
  const x = extra[lang];
  // Only the filter bar needs Next's search params boundary. Keeping the cards
  // outside it lets React attach to the existing images instead of replacing them.
  const search = useSyncExternalStore(listen, readSearch, () => null);
  const pre = search === null;
  const shown = shownBy(items, filters(new URLSearchParams(search ?? "")));
  return (
    <>
      <Suspense fallback={<Bar {...props} f={{}} pre />}>
        <FromAddress {...props} />
      </Suspense>
      <section className="wrap cat-list">
        {shown.length ? (
          <div className="cgrid" id={pre ? "cat-grid" : undefined}>{shown.map((i) => cards[i])}</div>
        ) : null}
        {(!shown.length || pre) && (
          <div className="cat-empty" id={pre ? "cat-empty" : undefined} hidden={pre && shown.length > 0} suppressHydrationWarning>
            <p className="h2">{x.empty}</p>
            <div className="row-links">
              <FilterLink className="btn btn--secondary" href={base}>{x.clear}</FilterLink>
              {emptyCta}
            </div>
          </div>
        )}
        {pre && <style id="cat-initial" />}
        {pre && <script dangerouslySetInnerHTML={{ __html: preScript(items, items.map((_, n) => t.count(n)).concat(t.count(items.length)), x.filters) }} />}
      </section>
    </>
  );
}

function filters(s: Pick<URLSearchParams, "get">): Filters {
  return { room: s.get("room") ?? undefined, budget: s.get("budget") ?? undefined, tone: s.get("tone") ?? undefined, sort: s.get("sort") ?? undefined };
}

function FromAddress(props: Props) {
  const q = useSearchParams();
  // Also refresh the list for a Next link to a different search on this page.
  useLayoutEffect(() => { subs.forEach((cb) => cb()); }, [q]);
  const own = useSyncExternalStore(listen, picked, () => null);
  return <Bar {...props} f={filters(own === null ? q : new URLSearchParams(own))} />;
}

const readSearch = () => window.location.search;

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
function FilterLink({ href, className, current, n, children }: { href: string; className?: string; current?: boolean; /** how many pieces it would leave */ n?: number; children: ReactNode }) {
  const go = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    window.history.pushState(null, "", href);
    last = here();
    subs.forEach((cb) => cb());
  };
  return <a className={className} href={href} onClick={go} data-n={n} aria-current={current ? "true" : undefined}>{children}</a>;
}

/**
 * One filter: on a wide screen a button that says what is picked and opens its choices under it; in a
 * phone's sheet the choices are simply there, under their name (the button is put away by the styles).
 */
function Filter({ label, value, children }: { label: string; value?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEarlyTaps(button);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("focusin", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div ref={box} className="cat-group" data-open={open || undefined} data-on={value ? "" : undefined}>
      <span className="tag cat-group-name">{label}</span>
      <button ref={button} data-early="" type="button" className="cat-pick" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {label}{value && <b>{value}</b>}<ChevronDown aria-hidden="true" strokeWidth={1.25} />
      </button>
      <div id={id} className="cat-choices"><div className="chips">{children}</div></div>
    </div>
  );
}

/**
 * The script the cached page runs as soon as its list is in the document, before the first frame:
 * the link's filters hide the pieces they leave out, set the count, the chips, the filter button
 * and the tabs. Temporary CSS rules leave the card nodes untouched for hydration.
 * Removing the initial stylesheet also clears all hiding and ordering on filter changes.
 */
function preScript(items: Item[], counts: string[], label: string) {
  const data = JSON.stringify({ i: items.map((it) => ({ r: it.rooms, m: it.min, t: it.tones })), c: counts, l: label });
  return `(function(){var d=${data.replace(/</g, "\\u003c")};var k=(${keptBySearch.toString()})(location.search,d.i);if(!k)return;` +
    `var g=document.getElementById("cat-grid");if(!g)return;var sheet=document.getElementById("cat-initial").sheet;for(var i=0;i<g.children.length;i++){var at=k.indexOf(i);sheet.insertRule("#cat-grid>:nth-child("+(i+1)+"){"+(at<0?"display:none":"order:"+at)+"}");}` +
    `var n=document.getElementById("cat-count");if(n)n.textContent=d.c[k.length];` +
    `if(!k.length){sheet.insertRule("#cat-grid{display:none}");var e=document.getElementById("cat-empty");if(e)e.hidden=false;}` +
    `var q=new URLSearchParams(location.search),on=0;document.querySelectorAll(".cat-filters .chip").forEach(function(a){var h=new URL(a.href).searchParams;` +
    `if(["room","budget","tone","sort"].some(function(x){return h.get(x)&&h.get(x)===q.get(x)})){a.setAttribute("aria-current","true");on++;}});` +
    `var b=document.querySelector(".fsheet-open");if(b&&on)b.textContent=d.l+" \u00b7 "+on;` +
    `document.querySelectorAll(".cat-tabs a").forEach(function(a){a.setAttribute("href",a.getAttribute("href").split("?")[0]+location.search);});})()`;
}

function Bar({ lang, base, tabs, rooms, items, f, pre = false }: Props & { f: Filters; pre?: boolean }) {
  const t = shopWords[lang];
  const x = extra[lang];
  const shown = shownBy(items, f);
  const filtered = Boolean(f.room || f.budget || f.tone);
  const qs = withFilter(f, {});
  /** a choice says how many pieces it would leave with the other filters as they are; one that leaves none is not offered */
  const chip = (key: keyof Filters, value: string, label: string, swatch?: string) => {
    const on = f[key] === value;
    const n = key === "sort" ? undefined : items.filter((it) => keeps(it, { ...f, [key]: value })).length;
    if (n === 0 && !on) return null;
    return <FilterLink key={value} className="chip" href={`${base}${withFilter(f, { [key]: on ? undefined : value })}`} current={on} n={n}>{swatch && <i className="chip-dot" style={{ background: swatch }} aria-hidden="true" />}{label}</FilterLink>;
  };
  const named = (list: readonly (readonly [string, string])[], v?: string) => list.find(([id]) => id === v)?.[1];
  const tones = TONES.map((o) => [o.id, o.label[lang], o.swatch] as const).filter(([id]) => items.some((it) => it.tones?.includes(id)));
  const roomList = rooms.map((r) => [r.value, r.label] as const);

  return (
    <div className="cat-bar">
      <nav className="wrap cat-tabs" aria-label={t.title}>
        <ul>
          {tabs.map((tab) => (
            <li key={tab.href}>
              <Link href={`${tab.href}${qs}`} scroll={false} data-keep-scroll aria-current={tab.current ? "page" : undefined}>
                {tab.pic}<span>{tab.label}</span><sup>{tab.n}</sup>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className="wrap cat-filters" aria-label={x.filters}>
        <FilterSheet label={x.filters} active={[f.room, f.budget, f.tone].filter(Boolean).length} done={shown.length ? `${x.see} ${t.count(shown.length)}` : x.close} close={x.close}>
          <Filter label={t.room} value={named(roomList, f.room)}>{roomList.map(([v, l]) => chip("room", v, l))}</Filter>
          <Filter label={t.budget} value={f.budget ? named(t.budgets, f.budget) : undefined}>{t.budgets.filter(([v]) => v).map(([v, l]) => chip("budget", v, l))}</Filter>
          {tones.length > 1 && <Filter label={t.tone} value={named(tones.map(([v, l]) => [v, l] as const), f.tone)}>{tones.map(([v, l, c]) => chip("tone", v, l, c))}</Filter>}
          <Filter label={t.sort} value={named(t.sorts, f.sort)}>{t.sorts.map(([v, l]) => chip("sort", v, l))}</Filter>
        </FilterSheet>
        <div className="cat-count">
          <p id={pre ? "cat-count" : undefined} aria-live="polite">{t.count(shown.length)}</p>
          {filtered && <FilterLink className="link" href={`${base}${withFilter({ sort: f.sort }, {})}`}>{x.clear}</FilterLink>}
        </div>
      </section>
    </div>
  );
}
