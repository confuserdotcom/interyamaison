import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { PHOTOS } from "@/lib/photos";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { em } from "./em";

/** One sentence, one fact line, one button; the organic brass mirror in an arch on the right. */
export function Hero({ lang, from }: { lang: Locale; from: string }) {
  const c = shopCopy[lang].home.hero;
  const photo = PHOTOS.organicBrass;
  return (
    <section className="home-hero" aria-labelledby="hero-h">
      <div className="wrap grid">
        <div className="home-hero-copy">
          <h1 id="hero-h">
            {c.lines.map((line, i) => (
              <span key={i} className="enter-line"><span style={{ "--i": i } as React.CSSProperties}>{em(line)}</span></span>
            ))}
          </h1>
          <p className="home-hero-fact">
            {c.fact(from).map((f, i) => <span key={i}>{f}</span>)}
          </p>
          <div className="home-hero-cta">
            <Btn href={`/${lang}/catalogue`} variant="primary" magnetic>{c.shop}</Btn>
            <Btn href={`/${lang}/creer`} variant="text">{c.create}</Btn>
          </div>
        </div>
        <div className="home-hero-pic" data-reveal data-enter>
          <Pic src={photo.src} alt={photo.alt[lang]} w={photo.w} h={photo.h} shape="arch" priority sizes="(min-width:1025px) 38vw, 90vw" />
        </div>
      </div>
    </section>
  );
}
