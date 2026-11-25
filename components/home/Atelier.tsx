import { Title } from "@/components/site/Title";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { PHOTOS } from "@/lib/photos";
import { shopCopy } from "@/lib/shop/copy";
import type { ShopSettings } from "@/lib/shop/settings";
import type { Locale } from "@/lib/site";

/** The showroom in two photos, and the three promises in numbers. */
export function Atelier({ lang, promise }: { lang: Locale; promise: ShopSettings["promise"] }) {
  const c = shopCopy[lang].home.atelier;
  const a = PHOTOS.showroom;
  const b = PHOTOS.showroomLadder;
  return (
    <section className="home-atelier" aria-labelledby="atelier-h">
      <div className="wrap grid home-atelier-in">
        <div className="atelier-a" data-reveal="clip" data-parallax="0.12">
          <Pic src={a.src} alt={a.alt[lang]} w={a.w} h={a.h} shape="arch" sizes="(min-width:1025px) 34vw, 60vw" />
        </div>
        <div className="atelier-copy">
          <Title id="atelier-h" eyebrow={c.eyebrow} lines={[c.h2]} tone="light" />
          <p className="lede">{c.p}</p>
          <dl className="atelier-facts">
            {c.facts(promise.guaranteeYears, promise.callbackHours, promise.returnDays).map(([n, d]) => (
              <div key={d}>
                <dt>{n}</dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
          <Btn href={`/${lang}/atelier`} variant="primary">{c.more}</Btn>
        </div>
        <div className="atelier-b" data-reveal="clip" data-parallax="0.2">
          <Pic src={b.src} alt={b.alt[lang]} w={b.w} h={b.h} shape="pebble" sizes="(min-width:1025px) 20vw, 40vw" />
        </div>
      </div>
    </section>
  );
}
