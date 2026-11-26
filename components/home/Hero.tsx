import Link from "next/link";
import type { CSSProperties } from "react";
import { Pic } from "@/components/site/Pic";
import { PHOTOS } from "@/lib/photos";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { em } from "./em";

/**
 * Full-bleed atelier photo, the light on the right 40%, a cedar scrim under the words on the left.
 * Three stepped uppercase lines rise on load; the glow layer flickers on like a neon tube (CSS only).
 * A client-funded video loop can later replace the still in `.hero-media` (keep the still as its poster).
 */
export function Hero({ lang, from }: { lang: Locale; from: string }) {
  const c = shopCopy[lang].home.hero;
  const photo = PHOTOS.hero;
  return (
    <section className="hero" aria-labelledby="hero-h" data-enter>
      <div className="hero-media">
        <Pic src={photo.src} alt={photo.alt[lang]} w={photo.w} h={photo.h} priority sizes="100vw" />
        <span className="hero-glow" aria-hidden="true" />
        <span className="hero-scrim" aria-hidden="true" />
      </div>
      <div className="wrap hero-in">
        <h1 id="hero-h" className="hero-h">
          {c.lines.map((line, i) => (
            <span key={i} className="enter-line hero-step" style={{ "--step": i } as CSSProperties}>
              <span style={{ "--i": i } as CSSProperties}>{em(line)}</span>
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
