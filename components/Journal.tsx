import { dateFormat } from "@/lib/intl";
import Link from "@/components/site/Link";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { type Article, journalCopy } from "@/lib/journal";
import { pages } from "@/lib/pages";
import { AMBIANCE, type Photo, roomPhotos } from "@/lib/photos";
import { roomPages } from "@/lib/roomPages";
import { BUSINESS_ID } from "@/lib/ld";
import { type Locale, SITE_URL } from "@/lib/site";
import { Block, Cta, Head } from "./ContentPages";

const date = (iso: string, lang: Locale) =>
  dateFormat(lang === "fr" ? "fr-MA" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

/** an article's picture: one of its room's own, not the one its card shows; else the workbench */
const cover = (a: Article): Photo => (a.room ? roomPhotos[a.room][3] : undefined) ?? AMBIANCE.bench;

export function JournalIndex({ lang, articles }: { lang: Locale; articles: Article[] }) {
  const c = journalCopy[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} lang={lang} />
      <Block>
        <ul className="journal-list">
          {articles.map((a) => {
            const ph = cover(a);
            return (
              <li key={a.slug}>
                <Link className="pcard" href={`/${lang}/journal/${a.slug}`}>
                  <Pic src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes="(min-width:901px) 45vw, 100vw" />
                  <time className="tag" dateTime={a.date}>{date(a.date, lang)}</time>
                  <h2 className="pcard-name">{a.title[lang]}</h2>
                  <p className="pcard-meta">{a.description[lang]}</p>
                  <span className="link-more">{c.read}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Block>
      <Cta p={pages[lang]} lang={lang} />
    </>
  );
}

export function ArticleBody({ a, lang }: { a: Article; lang: Locale }) {
  const c = journalCopy[lang];
  const ph = cover(a);
  const ld = {
    "@context": "https://schema.org", "@type": "Article", headline: a.title[lang], description: a.description[lang],
    datePublished: a.date, inLanguage: lang, image: `${SITE_URL}${ph.src}`,
    mainEntityOfPage: `${SITE_URL}/${lang}/journal/${a.slug}`,
    author: { "@type": "Organization", "@id": BUSINESS_ID, name: "Interya" }, publisher: { "@id": BUSINESS_ID },
  };
  return (
    <>
      <article className="article pg-block">
        <div className="wrap">
          <Link className="link article-back" href={`/${lang}/journal`}>← {c.back}</Link>
          <header className="article-head">
            <time className="tag" dateTime={a.date}>{date(a.date, lang)}</time>
            <h1>{a.title[lang]}</h1>
          </header>
          <div className="article-pic" data-reveal data-enter>
            <Pic src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes="(min-width:1025px) 36vw, 90vw" priority />
          </div>
          <div className="prose">
            {a.body[lang].map((s, i) => (
              <section key={i}>
                {s.h && <h2>{s.h}</h2>}
                {s.p.map((p) => <p key={p}>{p}</p>)}
              </section>
            ))}
            {a.room && (
              <Btn variant="secondary" href={`/${lang}/pieces/${a.room}`}>{c.roomLink} : {roomPages[lang].rooms[a.room].h1}</Btn>
            )}
          </div>
        </div>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <Cta p={pages[lang]} lang={lang} />
    </>
  );
}
