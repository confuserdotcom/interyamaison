import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { CardRow } from "./CardRow";
import { pages } from "@/lib/pages";
import type { OwnReviews } from "@/lib/publicReviews";
import { reviewPhotoUrl } from "@/lib/reviewPhoto";
import { GOOGLE, INSTAGRAM_HIGHLIGHT, MESSAGES, type Message, REVIEWS, type Said } from "@/lib/reviews";
import type { Review as ShopReview } from "@/lib/shop/data";
import { shopCopy } from "@/lib/shop/copy";
import type { Locale } from "@/lib/site";

type Quote = {
  key: string;
  /** where it comes from: a client's order page, the shop, Google, a message */
  from: "own" | "shop" | "google" | "message";
  text: string;
  /** the language it was written in, when known */
  lang?: string;
  /** our translation and where it comes from, when it is not in the page's language */
  tr?: { text: string; note: string };
  by: string[];
  stars?: number;
  reply?: string | null;
  /** the client's own photo with their review, approved by the atelier (ADR 0035) */
  photo?: { src: string; w: number; h: number; alt: string };
  /** the conversation around a message: what Interya asked and answered, the picture the client sent */
  chat?: Pick<Message, "asked" | "reply" | "photo">;
};

const ONE = (lang: Locale) => new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Real reviews only, in the order they carry weight: what clients left on their
 * order page after delivery (approved by the atelier), the reviews the team
 * entered for the shop, the Google review in its own words, then clients' own
 * messages shared on Instagram. Never invented examples (CON-371).
 */
export function Reviews({ lang, reviews, own }: { lang: Locale; reviews: ShopReview[]; own: OwnReviews }) {
  const c = shopCopy[lang].home.reviews;
  const h = pages[lang].home;
  const quote = (o: string) => (lang === "fr" ? `« ${o} »` : `“${o}”`);
  // two rows, not one (CON-404): reviews are a few lines, a client's message is a whole chat with
  // a photo, up to five times as tall. In one row the short cards left a wide empty band under them.
  const said: Quote[] = [
    ...own.items.map((r) => {
      const src = reviewPhotoUrl(r.photo?.path);
      return {
        from: "own" as const, key: `own-${r.at}-${r.author}`, text: r.text, lang: r.lang, by: [r.author, ...(r.city ? [r.city] : [])], stars: r.stars, reply: r.reply,
        photo: src && r.photo ? { src, w: r.photo.w, h: r.photo.h, alt: h.ownPhoto(r.author) } : undefined,
      };
    }),
    ...reviews.map((r) => ({
      from: "shop" as const, key: `shop-${r.author}-${r.body.slice(0, 12)}`, text: r.body, by: [r.author, ...(r.city ? [r.city] : [])], stars: r.rating,
    })),
    ...REVIEWS.map((r) => ({
      from: "google" as const, key: `g-${r.text}`, text: r.text, lang: r.lang, by: [r.author, h.reviewsOn], stars: r.stars,
      tr: r.lang !== lang ? { text: lang === "fr" ? r.fr : r.en, note: h.reviewsTranslated } : undefined,
    })),
  ];
  const messages: Quote[] = [
    ...MESSAGES.map((m) => ({
      from: "message" as const, key: `m-${m.text}`, text: m.text, lang: m.lang, by: [h.messagesBy], chat: { asked: m.asked, reply: m.reply, photo: m.photo },
      tr: m.lang !== lang ? { text: lang === "fr" ? m.fr : m.en, note: h.reviewsFrom[m.lang] } : undefined,
    })),
  ];
  // what Interya wrote: its own bubble, on the other side, said in the page's language under it
  const ours = (s: Said | undefined) => s && (
    <p className="chat-ours">
      <span className="sr-only">Interya : </span><span className="chat-bubble" lang={s.lang}>{s.text}</span>
      {s.lang !== lang && <small>{lang === "fr" ? s.fr : s.en}</small>}
    </p>
  );
  const card = (r: Quote) => (
    <figure key={r.key} className="home-quote" data-quote={r.from}>
      <div>
        {ours(r.chat?.asked)}
        {r.photo && <Pic className="chat-photo" src={r.photo.src} alt={r.photo.alt} w={r.photo.w} h={r.photo.h} sizes="260px" />}
        {r.chat?.photo && <Pic className="chat-photo" src={r.chat.photo.src} alt={r.chat.photo[lang]} w={r.chat.photo.w} h={r.chat.photo.h} sizes="260px" bg={r.chat.photo.bg} />}
        <blockquote lang={r.lang} dir={r.lang === "ar" ? "rtl" : undefined}>{r.text}</blockquote>
        {r.tr && <p className="home-quote-tr">{quote(r.tr.text)}<span>{r.tr.note}</span></p>}
        {ours(r.chat?.reply)}
        {r.reply && <p className="home-quote-reply" data-quote-reply><span>{h.ownReply}</span>{r.reply}</p>}
      </div>
      <figcaption>
        {r.by.map((b) => <span key={b}><bdi>{b}</bdi></span>)}
        {r.stars && <span data-quote-stars={r.stars} aria-label={`${r.stars} / 5`}>{r.stars} / 5</span>}
      </figcaption>
    </figure>
  );
  const score = ONE(lang).format(GOOGLE.rating);
  return (
    <section className="home-reviews" aria-labelledby="reviews-h">
      <div className="wrap home-head">
        <Title id="reviews-h" lines={[c.h2]} />
        <p className="home-reviews-score">
          <span aria-hidden="true">{"★".repeat(Math.round(GOOGLE.rating))}</span> {h.reviewsScore(score, GOOGLE.count)}
          {own.count > 0 && <span data-own-reviews={own.count}> · {h.ownSub(ONE(lang).format(own.avg ?? 5), own.count)}</span>}
        </p>
      </div>
      <CardRow label={h.reviewsList} prev={h.reviewsPrev} next={h.reviewsNext} pause={h.reviewsPause} play={h.reviewsPlay} endless={said.length > 2}>
        {said.map(card)}
      </CardRow>
      {messages.length > 0 && <>
        {/* an h2, not an h3: the messages are a topic beside the reviews, and screen readers list them with the other sections */}
        <h2 className="wrap home-reviews-sub" id="messages-h">{h.messagesH}</h2>
        <CardRow label={h.messagesList} prev={h.messagesPrev} next={h.messagesNext} pause={h.messagesPause} play={h.messagesPlay} endless={messages.length > 2}>
          {messages.map(card)}
        </CardRow>
      </>}
      <p className="wrap home-reviews-links">
        <a className="link link--tap" href={GOOGLE.url} target="_blank" rel="noopener noreferrer">{h.reviewsAll}</a>
        <a className="link link--tap" href={INSTAGRAM_HIGHLIGHT.url} target="_blank" rel="noopener noreferrer">{h.messagesAll}</a>
        <span>{h.reviewsWrite}</span>
      </p>
    </section>
  );
}
