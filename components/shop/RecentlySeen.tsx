"use client";
import Link from "@/components/site/Link";
import { useEffect } from "react";
import { Pic } from "@/components/site/Pic";
import { productUrl } from "@/lib/shop/catalog";
import { favWords } from "@/lib/shop/copy/fav";
import type { Seen } from "@/lib/shop/favourites";
import type { Locale } from "@/lib/site";
import { markSeen, useSeen } from "./favStore";

/** a product page notes that it was opened (CON-389): name and photo only, never the price */
export function SeenMark({ p }: { p: Omit<Seen, "at"> }) {
  // once per piece: the props object is new on each render, the slug is not
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { markSeen(p); }, [p.slug]);
  return null;
}

/**
 * « Vus récemment »: the last pieces opened on this phone, photo and name, each a link to its page
 * where today's price shows (CON-389). `not` leaves out the page's own piece. Nothing until there is
 * something: the server draws nothing, so a first visit never shows an empty title.
 */
export function RecentlySeen({ lang, not }: { lang: Locale; not?: string }) {
  const t = favWords[lang];
  const list = useSeen().filter((s) => s.slug !== not).slice(0, 6);
  if (!list.length) return null;
  return (
    <section className="wrap recent" aria-labelledby="recent-h" data-recent>
      <h2 id="recent-h" className="recent-h">{t.seen}</h2>
      <ul className="recent-row" aria-label={t.seenList}>
        {list.map((s) => (
          <li key={s.slug}>
            <Link href={productUrl(lang, s.slug)} className="recent-item" data-recent-item={s.slug}>
              <Pic src={s.src} alt="" w={s.w} h={s.h} sizes="140px" />
              <span>{s.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
