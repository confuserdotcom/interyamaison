import Link from "@/components/site/Link";
import type { CSSProperties } from "react";
import { mainImgProps } from "@/lib/arrivalPhoto";
import { HERO_ALT, HERO_TALL, HERO_WIDE, type HeroFilm as Film, type HeroFilmPair } from "@/lib/heroFilm";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { HeroFilm } from "./HeroFilm";

/**
 * Full-bleed picture, its subject on the right, a cedar scrim under the words on the left. Three
 * stepped lines, in sentence case, rise on load. The still comes first and is complete on its own;
 * the film the owner picked then plays over it, in a wide or an upright cut (lib/heroFilm.ts).
 */
export function Hero({ lang, from, film: { wide, tall } }: { lang: Locale; from: string; film: HeroFilmPair }) {
  const c = shopCopy[lang].home.hero;
  return (
    <section className="hero" aria-labelledby="hero-h" data-enter>
      <div className="hero-media">
        <Still wide={wide} tall={tall} alt={HERO_ALT[lang]} />
        <HeroFilm cuts={{ wide, tall }} play={c.play} pause={c.pause} />
        <span className="hero-scrim" aria-hidden="true" />
      </div>
      <div className="wrap hero-in">
        <h1 id="hero-h" className="hero-h">
          {c.lines.map((line, i) => (
            <span key={i} className="enter-line hero-step" style={{ "--step": i } as CSSProperties}>
              <span style={{ "--i": i } as CSSProperties}>{line}</span>
            </span>
          ))}
        </h1>
        <div className="hero-foot">
          <p className="hero-p">{c.p}</p>
          <p className="hero-fact">{c.fact(from).map((f, i) => <span key={i}>{f}</span>)}</p>
          <div className="hero-cta">
            <Link href={`/${lang}/catalogue`} className="hero-link" data-magnetic>{c.shop}<span aria-hidden="true">→</span></Link>
            <Link href={`/${lang}/creer`} className="hero-link hero-link--quiet">{c.create}</Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/**
 * The page's main picture: the first frame of this screen's film. Each shape has its own preload, so
 * a screen downloads only the one it shows.
 * A plain <img>, like Pic's main photo: React then holds a page change until it is ready (ADR 0031).
 */
function Still({ wide: w, tall: u, alt }: { wide: Film; tall: Film; alt: string }) {
  // the picture covers the screen, so on a screen narrower than its shape it is drawn wider than the
  // screen: asked for at that width, else the first frame is blurred and sharpens when the film starts
  const still = (f: Film) => mainImgProps({ src: f.poster, w: f.w, h: f.h, sizes: `max(100vw, ${Math.round((f.w / f.h) * 100)}vh)` }, alt);
  const wide = still(w), tall = still(u);
  return (
    <>
      <link rel="preload" as="image" href={wide.src} imageSrcSet={wide.srcSet} imageSizes={wide.sizes} media={HERO_WIDE} fetchPriority="high" />
      <link rel="preload" as="image" href={tall.src} imageSrcSet={tall.srcSet} imageSizes={tall.sizes} media={HERO_TALL} fetchPriority="high" />
      <picture className="pic">
        <source media={HERO_WIDE} srcSet={wide.srcSet} sizes={wide.sizes} width={w.w} height={w.h} />
        <img {...tall} alt={alt} />
      </picture>
    </>
  );
}
