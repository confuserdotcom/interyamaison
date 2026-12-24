import { Btn } from "@/components/site/Btn";
import { pages } from "@/lib/pages";
import type { Locale } from "@/lib/site";

/** The 404 body. Kept out of ContentPages so the [lang] not-found boundary ships no client code. */
export function NotFoundBody({ lang }: { lang: Locale }) {
  const n = pages[lang].notFound;
  return (
    <section className="pg-head wrap not-found" data-frame data-not-found={lang}>
      <div className="not-found-inner">
        <h1>{n.h1}</h1>
        <p className="lede">{n.sub}</p>
        <div className="error-actions">
          <Btn href={`/${lang}`} variant="primary">{n.home}</Btn>
          <Btn href={`/${lang}/catalogue`} variant="secondary">{n.shop}</Btn>
        </div>
      </div>
      <svg className="not-found-frame" viewBox="0 0 120 180" fill="none" stroke="currentColor" aria-hidden="true" focusable="false">
        <path d="M2 178 V60 A58 58 0 0 1 118 60 V178 Z" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M11 169 V60 A49 49 0 0 1 109 60 V169 Z" strokeWidth="1" strokeLinejoin="round" />
      </svg>
    </section>
  );
}
