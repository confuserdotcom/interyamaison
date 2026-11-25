import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { PHOTOS } from "@/lib/photos";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";
import { em } from "./em";

/** The one dark band: a photo found online, then the piece we make from it. */
export function PhotoBand({ lang }: { lang: Locale }) {
  const c = shopCopy[lang].home.photo;
  // a backlit organic mirror seen online, and the one the atelier made and hung
  const seen = PHOTOS.bathOrganic;
  const made = PHOTOS.bathOrganicUnit;
  return (
    <section className="home-band" aria-labelledby="band-h">
      <div className="wrap grid home-band-in">
        <div className="home-band-copy">
          <h2 id="band-h">{em(c.h2)}</h2>
          <p className="lede">{c.p}</p>
          <Btn href={`/${lang}/photo`} variant="primary">{c.cta}</Btn>
        </div>
        <div className="home-band-pair">
          <figure className="band-a">
            <Pic src={seen.src} alt={seen.alt[lang]} w={seen.w} h={seen.h} sizes="(min-width:1025px) 22vw, 45vw" />
            <span className="band-tag">{c.yours}</span>
          </figure>
          <figure className="band-b" data-reveal>
            <Pic src={made.src} alt={made.alt[lang]} w={made.w} h={made.h} shape="arch" sizes="(min-width:1025px) 26vw, 50vw" />
            <span className="band-tag">{c.ours}</span>
          </figure>
        </div>
      </div>
    </section>
  );
}
