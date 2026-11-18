import Image from "next/image";
import { type PagesDict } from "@/lib/pages";
import { PHOTOS } from "@/lib/photos";
import type { Locale } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { PhotoStrip } from "./PhotoStrip";
import { Rise } from "./Rise";
import { pageArt } from "./pageArt";

/** "Send us your drawing": the custom and CNC work, with a real piece. */
export function CncTeaser({ p, lang }: { p: PagesDict; lang: Locale }) {
  const h = p.home;
  return (
    <section className="page-block tone-cream home-cnc">
      <div className="wrap home-cnc-grid">
        <div className="home-cnc-copy">
          <Rise text={h.cncH} />
          <p className="lede">{h.cncSub}</p>
          <ul className="chips" aria-label={p.pages["sur-mesure"].filesH}>
            {h.cncFiles.map((f) => <li key={f}>{f}</li>)}
          </ul>
          <a className="btn" href={`/${lang}/sur-mesure`}>{h.cncCta}</a>
        </div>
        <figure className="home-cnc-photo">
          <Image src={PHOTOS.prayerCorner.src} alt={PHOTOS.prayerCorner.alt[lang]} width={PHOTOS.prayerCorner.w} height={PHOTOS.prayerCorner.h} sizes="(max-width: 900px) 100vw, 40vw" />
        </figure>
      </div>
    </section>
  );
}

/** A strip of what the showroom holds right now. */
export function WorkStrip({ p, lang }: { p: PagesDict; lang: Locale }) {
  return (
    <>
      <PhotoStrip h2={p.home.workH} lang={lang} photos={[PHOTOS.bathOrganic, PHOTOS.artPeony, PHOTOS.showroom, PHOTOS.artBoat]} />
      <div className="wrap home-work-more"><a className="link-more" href={`/${lang}/pieces`}>{p.home.workCta}</a></div>
    </>
  );
}

export function ProsStrip({ p, lang }: { p: PagesDict; lang: Locale }) {
  const h = p.home;
  return (
    <section className="home-pros">
      <div className="wrap home-pros-inner">
        <DrawOnView className="home-pros-art"><svg viewBox="0 0 240 200" aria-hidden="true">{pageArt.series}</svg></DrawOnView>
        <div>
          <h2>{h.prosH}</h2>
          <p>{h.prosSub}</p>
        </div>
        <a className="btn btn-line" href={`/${lang}/professionnels`}>{h.prosCta}</a>
      </div>
    </section>
  );
}

/** Three questions from the FAQ, one from each of the first groups. */
export function FaqPreview({ p, lang }: { p: PagesDict; lang: Locale }) {
  const items = p.pages.faq.groups.slice(0, 3).map((g) => g.items[0]);
  return (
    <section className="page-block">
      <div className="wrap faq">
        <Rise text={p.home.faqH} />
        <div className="faq-group">
          {items.map((it) => (
            <details key={it.q} className="faq-item">
              <summary>{it.q}</summary>
              <p>{it.a}</p>
            </details>
          ))}
        </div>
        <a className="link-more" href={`/${lang}/faq`}>{p.home.faqAll}</a>
      </div>
    </section>
  );
}
