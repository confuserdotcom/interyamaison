import { type Article, articles, journalCopy } from "@/lib/journal";
import { pages } from "@/lib/pages";
import { roomPages } from "@/lib/roomPages";
import type { Locale } from "@/lib/site";
import { Cta, Head } from "./ContentPages";
import { pageArt } from "./pageArt";

const date = (iso: string, lang: Locale) =>
  new Intl.DateTimeFormat(lang === "fr" ? "fr-MA" : "en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

export function JournalIndex({ lang }: { lang: Locale }) {
  const c = journalCopy[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.question} />
      <section className="page-block">
        <div className="wrap">
          <ul className="journal-list">
            {articles.map((a, i) => (
              <li key={a.slug} className={`card tint-${i % 3}`}>
                <a href={`/${lang}/journal/${a.slug}`}>
                  <time className="hand" dateTime={a.date}>{date(a.date, lang)}</time>
                  <h2>{a.title[lang]}</h2>
                  <p>{a.description[lang]}</p>
                  <span className="link-more">{c.read}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <Cta p={pages[lang]} lang={lang} />
    </>
  );
}

export function ArticleBody({ a, lang }: { a: Article; lang: Locale }) {
  const c = journalCopy[lang];
  const ld = {
    "@context": "https://schema.org", "@type": "Article", headline: a.title[lang], description: a.description[lang],
    datePublished: a.date, inLanguage: lang, author: { "@type": "Organization", name: "Interya Maison" },
  };
  return (
    <>
      <article className="page-block article">
        <div className="wrap article-inner">
          <a className="article-back" href={`/${lang}/journal`}>{c.back}</a>
          <time className="hand" dateTime={a.date}>{date(a.date, lang)}</time>
          <h1>{a.title[lang]}</h1>
          {a.body[lang].map((s, i) => (
            <section key={i}>
              {s.h && <h2>{s.h}</h2>}
              {s.p.map((p) => <p key={p}>{p}</p>)}
            </section>
          ))}
          {a.room && (
            <a className="btn btn-line" href={`/${lang}/pieces/${a.room}`}>{c.roomLink} : {roomPages[lang].rooms[a.room].h1}</a>
          )}
        </div>
      </article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <Cta p={pages[lang]} lang={lang} />
    </>
  );
}
