import Link from "@/components/site/Link";
import type { CSSProperties } from "react";
import { mainImgProps } from "@/lib/arrivalPhoto";
import { HERO_ALT, HERO_FILM, HERO_TALL, HERO_WIDE } from "@/lib/heroFilm";
import { PHOTOS } from "@/lib/photos";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { HeroFilm } from "./HeroFilm";

/**
 * Full-bleed picture, its subject on the right, a cedar scrim under the words on the left. Three
 * stepped lines, in sentence case, rise on load. The still comes first and is complete on its own;
 * the film of a mirror being made then plays over it (CON-412, lib/heroFilm.ts). On upright screens
 * the still is the atelier photo, with its glow that flickers on like a neon tube (CSS only).
 */
export function Hero({ lang, from }: { lang: Locale; from: string }) {
  const c = shopCopy[lang].home.hero;
  return (
    <section className="hero" aria-labelledby="hero-h" data-enter>
      <div className="hero-media">
        <Still alt={HERO_ALT[lang]} />
        <HeroFilm play={c.play} pause={c.pause} />
        <span className="hero-glow" aria-hidden="true" />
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
 * The page's main picture: the film's first frame, or on an upright screen the photo (until the
 * vertical film is there). Each has its own preload, so a screen downloads only the one it shows.
 * A plain <img>, like Pic's main photo: React then holds a page change until it is ready (ADR 0031).
 */
function Still({ alt }: { alt: string }) {
  const still = (p: { src: string; w: number; h: number }) => mainImgProps({ ...p, sizes: "100vw" }, alt);
  const { wide: f, tall: t } = HERO_FILM;
  const wide = still({ src: f.poster, w: f.w, h: f.h });
  const tall = still(t ? { src: t.poster, w: t.w, h: t.h } : PHOTOS.hero);
  return (
    <>
      <link rel="preload" as="image" href={wide.src} imageSrcSet={wide.srcSet} imageSizes={wide.sizes} media={HERO_WIDE} fetchPriority="high" />
      <link rel="preload" as="image" href={tall.src} imageSrcSet={tall.srcSet} imageSizes={tall.sizes} media={HERO_TALL} fetchPriority="high" />
      <picture className="pic">
        <source media={HERO_WIDE} srcSet={wide.srcSet} sizes={wide.sizes} width={f.w} height={f.h} />
        <img {...tall} alt={alt} />
      </picture>
    </>
  );
}
