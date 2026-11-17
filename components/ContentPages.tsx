import type { ReactNode } from "react";
import { BUSINESS, mailto, whatsappLink } from "@/lib/business";
import { type PageId, type PagesDict, pages } from "@/lib/pages";
import type { Locale } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { Process } from "./Process";
import { Rise } from "./Rise";
import { pageArt } from "./pageArt";

type Item = { t: string; d: string };

/** The top of every content page: the title rises, the drawing draws itself. */
function Head({ h1, lede, art, children }: { h1: string; lede: string; art: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div className="wrap page-head-grid">
        <div className="page-head-copy">
          <Rise as="h1" text={h1} />
          <p className="lede">{lede}</p>
          {children}
        </div>
        <DrawOnView className="page-head-art">
          <svg viewBox="0 0 240 200" aria-hidden="true">{art}</svg>
        </DrawOnView>
      </div>
    </header>
  );
}

/** A titled group of cards, each with an optional drawing. */
function Cards({ h2, items, art, numbered = false, tone = "paper" }: {
  h2: string; items: Item[]; art?: ReactNode[]; numbered?: boolean; tone?: "paper" | "cream";
}) {
  return (
    <section className={`page-block tone-${tone}`}>
      <div className="wrap">
        <Rise text={h2} />
        <ul className={`page-cards${items.length === 4 ? " four" : ""}`}>
          {items.map((it, i) => (
            <li key={it.t} className={`card tint-${i % 3}`}>
              {art?.[i] && (
                <DrawOnView className="page-card-art">
                  <svg viewBox="0 0 240 200" aria-hidden="true">{art[i]}</svg>
                </DrawOnView>
              )}
              {numbered && <span className="hand page-n">{i + 1}</span>}
              <h3>{it.t}</h3>
              <p>{it.d}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The closing invitation, the same everywhere. */
function Cta({ p, lang, subject, body, primary }: { p: PagesDict; lang: Locale; subject?: string; body?: string; primary?: string }) {
  const wa = whatsappLink(subject ?? p.cta.subject);
  return (
    <section className="page-cta">
      <div className="wrap page-cta-inner">
        <Rise text={p.cta.h2} />
        <p className="lede">{p.cta.sub}</p>
        <div className="actions">
          <a className="btn btn-big" href={mailto(subject ?? p.cta.subject, body)}>{primary ?? p.cta.write}</a>
          {wa && <a className="btn btn-big btn-line" href={wa}>{p.cta.whatsapp}</a>}
          <a className="btn btn-big btn-line" href={`/${lang}/configurateur`}>{p.cta.configure}</a>
        </div>
      </div>
    </section>
  );
}

function Atelier({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.atelier;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.bench} />
      <Cards h2={c.valuesH} items={c.values} />
      <Process h2={p.process.h2} sub={p.process.sub} steps={p.process.steps} />
      <Cards h2={c.toolsH} items={c.tools} art={[pageArt.machine, pageArt.bench, pageArt.storefront]} tone="cream" />
      <Cta p={p} lang={lang} />
    </>
  );
}

function Custom({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages["sur-mesure"];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.shapes}>
        <div className="actions">
          <a className="btn" href={mailto(c.subject)}>{c.send}</a>
          <a className="btn btn-line" href={`/${lang}/configurateur`}>{p.cta.configure}</a>
        </div>
      </Head>
      <Cards h2={c.makeH} items={c.make} art={pageArt.makeArt} />
      <Cards h2={c.howH} items={c.how} art={pageArt.howArt} numbered tone="cream" />
      <section className="page-block">
        <div className="wrap files">
          <Rise text={c.filesH} />
          <dl className="files-list">
            {c.files.map((f) => (
              <div key={f.t}><dt>{f.t}</dt><dd>{f.d}</dd></div>
            ))}
          </dl>
          <p className="files-note">{c.filesNote}</p>
          <a className="btn" href={mailto(c.subject)}>{c.send}</a>
        </div>
      </section>
      <Cta p={p} lang={lang} subject={c.subject} primary={c.send} />
    </>
  );
}

function Pros({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.professionnels;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.series}>
        <div className="actions">
          <a className="btn" href={mailto(c.subject, c.body)}>{c.ask}</a>
        </div>
      </Head>
      <Cards h2={c.forH} items={c.for} art={pageArt.forArt} />
      <Cards h2={c.whyH} items={c.why} numbered tone="cream" />
      <Cta p={p} lang={lang} subject={c.subject} body={c.body} primary={c.ask} />
    </>
  );
}

function Showroom({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.showroom;
  const hours = BUSINESS.hours[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.storefront}>
        <div className="actions">
          <a className="btn" href={mailto(c.subject)}>{c.book}</a>
        </div>
      </Head>
      <Cards h2={c.whatH} items={c.what} />
      <section className="page-block tone-cream">
        <div className="wrap visit">
          <Rise text={c.whereH} />
          <dl className="visit-list">
            <div>
              <dt>{c.address}</dt>
              <dd>{BUSINESS.street ? `${BUSINESS.street}, ${BUSINESS.city}` : `${BUSINESS.city}. ${c.soon}`}</dd>
            </div>
            <div>
              <dt>{c.hours}</dt>
              <dd>{hours ? hours.map((h) => <span key={h}>{h}</span>) : c.soon}</dd>
            </div>
          </dl>
          <p className="hand visit-bring">{c.bring}</p>
          <div className="actions">
            <a className="btn" href={mailto(c.subject)}>{c.book}</a>
            {BUSINESS.mapsUrl && <a className="btn btn-line" href={BUSINESS.mapsUrl} rel="noopener" target="_blank">{c.directions}</a>}
          </div>
        </div>
      </section>
      <Cta p={p} lang={lang} subject={c.subject} />
    </>
  );
}

function Faq({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.faq;
  // tells search engines these are questions and answers
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: c.groups.flatMap((g) => g.items.map((it) => ({
      "@type": "Question", name: it.q, acceptedAnswer: { "@type": "Answer", text: it.a },
    }))),
  };
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.question} />
      <section className="page-block">
        <div className="wrap faq">
          {c.groups.map((g) => (
            <div key={g.h} className="faq-group">
              <h2 className="faq-h">{g.h}</h2>
              {g.items.map((it) => (
                <details key={it.q} className="faq-item">
                  <summary>{it.q}</summary>
                  <p>{it.a}</p>
                </details>
              ))}
            </div>
          ))}
        </div>
      </section>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <Cta p={p} lang={lang} />
    </>
  );
}

function Delivery({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.livraison;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.truck} />
      <Cards h2={c.title} items={c.blocks} />
      <section className="page-block tone-cream">
        <div className="wrap prep">
          <Rise text={c.prepH} />
          <ul className="prep-list">
            {c.prep.map((x) => <li key={x}>{x}</li>)}
          </ul>
        </div>
      </section>
      <Cta p={p} lang={lang} />
    </>
  );
}

function Care({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.entretien;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.spray} />
      <section className="page-block">
        <div className="wrap">
          <dl className="care-list">
            {c.items.map((it, i) => (
              <div key={it.t} className={`tint-${i % 3}`}><dt>{it.t}</dt><dd>{it.d}</dd></div>
            ))}
          </dl>
        </div>
      </section>
      <Cta p={p} lang={lang} />
    </>
  );
}

const bodies: Record<PageId, (props: { p: PagesDict; lang: Locale }) => ReactNode> = {
  atelier: Atelier,
  "sur-mesure": Custom,
  professionnels: Pros,
  showroom: Showroom,
  faq: Faq,
  livraison: Delivery,
  entretien: Care,
};

export function ContentPage({ id, lang }: { id: PageId; lang: Locale }) {
  const Body = bodies[id];
  return <Body p={pages[lang]} lang={lang} />;
}

export function NotFoundBody({ lang }: { lang: Locale }) {
  const n = pages[lang].notFound;
  return (
    <section className="page-head not-found">
      <div className="wrap not-found-inner">
        <DrawOnView className="not-found-art">
          <svg viewBox="0 0 240 200" aria-hidden="true">{pageArt.emptyFrame}</svg>
        </DrawOnView>
        <h1>{n.h1}</h1>
        <p className="lede">{n.sub}</p>
        <a className="btn btn-big" href={`/${lang}`}>{n.home}</a>
      </div>
    </section>
  );
}
