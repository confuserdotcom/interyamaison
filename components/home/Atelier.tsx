import { Title } from "@/components/site/Title";
import { Btn } from "@/components/site/Btn";
import { shopCopy } from "@/lib/shop/copy";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";

export function Atelier({ lang, promise }: { lang: Locale; promise: ShopSettings["promise"] }) {
  const c = shopCopy[lang].home.atelier;
  return (
    <section className="home-atelier" aria-labelledby="atelier-h">
      <div className="wrap home-atelier-in">
        <Title
          id="atelier-h"
          eyebrow={lang === "fr" ? "Oujda, Maroc" : "Oujda, Morocco"}
          lines={[c.h2]}
          tone="light"
          signature
        />
        <div className="atelier-copy">
          <p className="lede">{c.p}</p>
          <p className="atelier-promise" data-promise>{c.promise(promise.guaranteeYears, promise.callbackHours, promise.returnDays)}</p>
          <Btn href={`/${lang}/atelier`} variant="primary">{c.more}</Btn>
        </div>
      </div>
    </section>
  );
}
