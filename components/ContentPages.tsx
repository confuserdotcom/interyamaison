import type { ReactNode } from "react";
import { BUSINESS, mailto, whatsappLink } from "@/lib/business";
import { type PageId, type PagesDict, pages } from "@/lib/pages";
import type { Locale } from "@/lib/site";
import { CncCut } from "./CncCut";
import { ContactForm } from "./ContactForm";
import { DrawOnView } from "./DrawOnView";
import { Process } from "./Process";
import { Rise } from "./Rise";
import { pageArt } from "./pageArt";
import { atelierArt } from "./atelierArt";
import { PhotoStrip } from "./PhotoStrip";
import { PHOTOS } from "@/lib/photos";

type Item = { t: string; d: string };

/** The top of every content page: the title rises, the drawing draws itself. */
export function Head({ h1, lede, art, children, viewBox = "0 0 240 200" }: { h1: string; lede: string; art: ReactNode; children?: ReactNode; viewBox?: string }) {
  return (
    <header className="page-head">
      <div className="wrap page-head-grid">
        <div className="page-head-copy">
          <Rise as="h1" text={h1} />
          <p className="lede">{lede}</p>
          {children}
        </div>
        <DrawOnView className="page-head-art">
          <svg viewBox={viewBox} aria-hidden="true">{art}</svg>
        </DrawOnView>
      </div>
    </header>
  );
}

/** A titled group of cards, each with an optional drawing. */
export function Cards({ h2, items, art, numbered = false, tone = "paper" }: {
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
export function Cta({ p, lang, subject, body, primary }: { p: PagesDict; lang: Locale; subject?: string; body?: string; primary?: string }) {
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
      <section className="page-block tone-cream">
        <div className="wrap">
          <Rise text={c.dayH} />
          <ol className="day">
            {c.day.map((it, i) => (
              <li key={it.t}>
                <DrawOnView className="day-art">
                  <svg viewBox="0 0 480 340" aria-hidden="true">{atelierArt[i]}</svg>
                </DrawOnView>
                <h3><span className="hand page-n">{i + 1}</span> {it.t}</h3>
                <p>{it.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <Process h2={p.process.h2} sub={p.process.sub} steps={p.process.steps} />
      <PhotoStrip h2={p.photos.atelier} lang={lang} photos={[PHOTOS.showroom, PHOTOS.prayerCorner, PHOTOS.artGoldFlowers, PHOTOS.bathRound]} />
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
      <section className="page-block cnc-section">
        <div className="wrap">
          <div>
            <Rise text={c.cutH} />
            <p className="lede">{c.cutSub}</p>
          </div>
          <CncCut steps={c.cutSteps} label={c.cutAlt} />
        </div>
      </section>
      <Cards h2={c.makeH} items={c.make} art={pageArt.makeArt} />
      <PhotoStrip h2={p.photos.cnc} lang={lang} photos={[PHOTOS.prayerCorner, PHOTOS.organicBrass, PHOTOS.wavyStanding]} tone="cream" />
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
      <PhotoStrip h2={p.photos.showroom} lang={lang} photos={[PHOTOS.showroom, PHOTOS.showroomLadder, PHOTOS.artPeony, PHOTOS.artBlue]} />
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

function Contact({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.contact;
  const wa = whatsappLink(c.subject);
  const socials = [["Instagram", BUSINESS.instagram], ["Facebook", BUSINESS.facebook], ["TikTok", BUSINESS.tiktok]]
    .filter((x): x is [string, string] => Boolean(x[1]));
  return (
    <>
      <Head h1={c.h1} lede={c.lede} art={pageArt.question} />
      <section className="page-block">
        <div className="wrap contact-grid">
          <ContactForm c={c} email={BUSINESS.email} />
          <aside className="contact-direct">
            <h2>{c.directH}</h2>
            <dl>
              <div>
                <dt>{c.call}</dt>
                <dd>{BUSINESS.phones.map((n) => <a key={n} href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>)}</dd>
              </div>
              {wa && (
                <div><dt>WhatsApp</dt><dd><a href={wa}>{p.cta.whatsapp}</a></dd></div>
              )}
              <div>
                <dt>{c.write}</dt>
                <dd><a href={mailto(c.subject)}>{BUSINESS.email}</a></dd>
              </div>
              {BUSINESS.street && (
                <div>
                  <dt>{p.pages.showroom.address}</dt>
                  <dd>
                    {BUSINESS.mapsUrl ? <a href={BUSINESS.mapsUrl} rel="noopener" target="_blank">{`${BUSINESS.street}, ${BUSINESS.city}`}</a> : `${BUSINESS.street}, ${BUSINESS.city}`}
                  </dd>
                </div>
              )}
              {BUSINESS.hours[lang] && (
                <div>
                  <dt>{p.pages.showroom.hours}</dt>
                  <dd>{BUSINESS.hours[lang]!.map((h) => <span key={h} className="contact-hours">{h}</span>)}</dd>
                </div>
              )}
              <div>
                <dt>{c.follow}</dt>
                <dd>{socials.map(([name, href]) => <a key={name} href={href} rel="noopener" target="_blank">{name}</a>)}</dd>
              </div>
            </dl>
            <p className="hand contact-dm">{c.dm}</p>
          </aside>
        </div>
      </section>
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
  contact: Contact,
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
