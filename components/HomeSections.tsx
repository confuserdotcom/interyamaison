import Image from "next/image";
import { type PagesDict } from "@/lib/pages";
import { PHOTOS } from "@/lib/photos";
import { getOwnReviews } from "@/lib/publicReviews";
import { GOOGLE, INSTAGRAM_HIGHLIGHT, MESSAGES, REVIEWS } from "@/lib/reviews";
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

/** Real reviews only: the Google listing with the score it shows, then clients' own messages shared on Instagram. */
export async function Reviews({ p, lang }: { p: PagesDict; lang: Locale }) {
  const h = p.home;
  const own = await getOwnReviews();
  const score = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(GOOGLE.rating);
  return (
    <section className="page-block home-reviews" aria-labelledby="reviews-h">
      <div className="wrap">
        <h2 id="reviews-h">{h.reviewsH}</h2>
        <p className="home-reviews-score">
          <span className="stars" aria-hidden="true">{"★".repeat(Math.round(GOOGLE.rating))}</span>
          {h.reviewsScore(score, GOOGLE.count)}
        </p>
        <ul className="home-reviews-list">
          {REVIEWS.map((r) => (
            <li key={r.text}>
              <blockquote>
                <p lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined} className="review-own">{r.text}</p>
                {r.lang !== lang && <p className="review-tr">{lang === "fr" ? `« ${r.fr} »` : `“${r.en}”`}<span>{h.reviewsTranslated}</span></p>}
              </blockquote>
              <p className="review-by">
                <span className="stars" aria-label={`${r.stars}/5`}>{"★".repeat(r.stars)}</span>
                <span><bdi lang={r.lang}>{r.author}</bdi>, {h.reviewsOn}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="home-reviews-links">
          <a className="link-more" href={GOOGLE.url} target="_blank" rel="noopener noreferrer">{h.reviewsAll}</a>
          <span>{h.reviewsWrite}</span>
        </p>
        <h3 className="home-messages-h">{h.messagesH}</h3>
        <ul className="home-messages">
          {MESSAGES.map((m) => (
            <li key={m.text}>
              <blockquote>
                <p lang={m.lang} className="message-own">{m.text}</p>
                {m.lang !== lang && <p className="review-tr">{lang === "fr" ? `« ${m.fr} »` : `“${m.en}”`}<span>{h.reviewsFrom[m.lang]}</span></p>}
              </blockquote>
              <p className="review-by">{h.messagesBy}</p>
            </li>
          ))}
        </ul>
        <p className="home-reviews-links">
          <a className="link-more" href={INSTAGRAM_HIGHLIGHT.url} target="_blank" rel="noopener noreferrer">{h.messagesAll}</a>
        </p>
        {own.items.length > 0 && (
          <>
            <h3 className="home-own-h" data-own-reviews={own.count}>{h.ownH}</h3>
            <p className="home-own-sub">{h.ownSub(new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(own.avg ?? 5), own.count)}</p>
            <ul className="home-own">
              {own.items.map((r) => (
                <li key={`${r.at}${r.author}`}>
                  <blockquote>
                    <p lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined} className="own-text">{r.text}</p>
                  </blockquote>
                  <p className="review-by">
                    <span className="stars" aria-label={`${r.stars}/5`}>{"★".repeat(r.stars)}</span>
                    <span><bdi>{r.author}</bdi>{r.city ? <>, <bdi>{r.city}</bdi></> : null}</span>
                  </p>
                  {r.reply && <p className="own-reply"><span>{h.ownReply}</span>{r.reply}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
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
