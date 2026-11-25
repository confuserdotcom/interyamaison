import { Btn } from "@/components/site/Btn";
import { pages } from "@/lib/pages";
import type { Locale } from "@/lib/site";

/** The 404 body. Kept out of ContentPages so the [lang] not-found boundary ships no client code. */
export function NotFoundBody({ lang }: { lang: Locale }) {
  const n = pages[lang].notFound;
  return (
    <section className="page-head not-found">
      <div className="wrap not-found-inner">
        <h1>{n.h1}</h1>
        <p className="lede">{n.sub}</p>
        <Btn href={`/${lang}`} variant="primary">{n.home}</Btn>
      </div>
    </section>
  );
}
