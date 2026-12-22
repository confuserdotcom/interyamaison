"use client";
import Link from "@/components/site/Link";
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { Btn } from "@/components/site/Btn";
import { capture } from "@/lib/analytics/send";
import { favWords } from "@/lib/shop/copy/fav";
import type { Locale } from "@/lib/site";
import { dropFav, useFavs } from "./favStore";

const noop = () => () => {};

/**
 * « Mes favoris » (CON-389). The server draws a card for every piece sold today, with today's price;
 * this shows the ones kept on this phone, newest first. A kept piece the catalogue no longer has
 * shows as no longer sold, with a way to similar pieces and to drop it, like the cart (CON-106).
 * Prices never come from the phone: there are none in what it keeps (lib/shop/favourites.ts).
 */
export function FavGrid({ lang, cards, home }: { lang: Locale; cards: { slug: string; card: ReactNode }[]; home: string }) {
  const t = favWords[lang];
  const favs = useFavs();
  // false on the server and during hydration: the list is only known in the browser
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const told = useRef(false);
  useEffect(() => {
    if (!ready || told.current) return;
    told.current = true;
    capture({ name: "favourites_open", props: { count: favs.length } });
  }, [ready, favs.length]);
  if (!ready) return <div className="fav-wait" aria-busy="true" />;
  if (!favs.length) {
    return (
      <div className="fav-empty" data-fav-empty>
        <p>{t.empty}</p>
        <Btn href={`${home}/catalogue`}>{t.browse}</Btn>
      </div>
    );
  }
  const bySlug = new Map(cards.map((c) => [c.slug, c]));
  return (
    <>
      <p className="fav-count" aria-live="polite">{t.count(favs.length)}</p>
      <div className="cgrid" data-fav-grid>
        {favs.map((f) => {
          const c = bySlug.get(f.slug);
          if (c) return <div key={f.slug} className="fav-cell" data-fav-item={f.slug}>{c.card}</div>;
          return (
            <div key={f.slug} className="fav-gone" data-fav-gone={f.slug}>
              <h3 className="pcard-name">{f.name}</h3>
              <p>{t.gone}</p>
              <Link className="link link--tap" href={`${home}/catalogue`}>{t.similar}</Link>
              <button type="button" className="fav-drop link link--tap" onClick={() => dropFav(f.slug)}>{t.drop}</button>
            </div>
          );
        })}
      </div>
    </>
  );
}
