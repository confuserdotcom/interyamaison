import Link from "@/components/site/Link";
import type { ReactNode } from "react";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { mailto, whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { type PageId, type PagesDict, pages } from "@/lib/pages";
import { PHOTOS, type Photo } from "@/lib/photos";
import type { Locale } from "@/lib/site";
import { shopCopy } from "@/lib/shop/copy";
import { getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/money";
import { ContactChoice } from "./ContactChoice";
import { ContactForm } from "./ContactForm";
import { ProForm } from "./ProForm";
import { proCopy } from "@/lib/proCopy";

type Item = { t: string; d: string };

/**
 * The top of every content page: title and lede on the left, one photograph on the right when there is one.
 * The arch is the atelier's signature, so only the atelier page asks for it (CON-373).
 */
export function Head({ h1, lede, photo, lang, arch = false, children }: { h1: string; lede: string; photo?: Photo; lang: Locale; arch?: boolean; children?: ReactNode }) {
  return (
    <header className="pg-head wrap" data-photo={photo ? "" : undefined}>
      <div className="pg-head-copy">
        <h1>{h1}</h1>
        <p className="lede">{lede}</p>
        {children}
      </div>
      {photo && (
        <div className="pg-head-pic" data-reveal data-enter>
          <Pic src={photo.src} alt={photo.alt[lang]} w={photo.w} h={photo.h} sizes="(min-width:1025px) 36vw, 90vw" shape={arch ? "arch" : "rect"} priority />
        </div>
      )}
    </header>
  );
}

/** A titled block on the page; `tint` puts it on the surface colour. */
export function Block({ h2, tint = false, children, className = "" }: { h2?: string; tint?: boolean; children: ReactNode; className?: string }) {
  return (
    <section className={`pg-block${tint ? " pg-block--tint" : ""} ${className}`.trim()}>
      <div className="wrap">
        {h2 && <h2>{h2}</h2>}
        {children}
      </div>
    </section>
  );
}

/** A titled group of short cards: a rule, a title, two lines. */
export function Cards({ h2, items, numbered = false, tint = false }: { h2: string; items: Item[]; numbered?: boolean; tint?: boolean }) {
  return (
    <Block h2={h2} tint={tint}>
      <ul className={`pg-cards${items.length === 4 ? " four" : ""}`}>
        {items.map((it, i) => (
          <li key={it.t}>
            {numbered && <span className="tag">{`0${i + 1}`}</span>}
            <h3>{it.t}</h3>
            <p>{it.d}</p>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** A row of the atelier's own photographs, no captions. */
export function Strip({ photos, lang }: { photos: Photo[]; lang: Locale }) {
  return (
    <section className="pg-block pg-strip-block">
      <div className="wrap">
        <div className="pg-strip" style={{ "--n": Math.min(photos.length, 4) } as React.CSSProperties}>
          {photos.slice(0, 4).map((ph) => (
            <Pic key={ph.src} src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes="(min-width:1025px) 25vw, 50vw" />
          ))}
        </div>
      </div>
    </section>
  );
}

/** The closing invitation, the same everywhere. */
export async function Cta({ p, lang, subject, body, primary }: { p: PagesDict; lang: Locale; subject?: string; body?: string; primary?: string }) {
  const b = await getBusiness();
  const wa = whatsappLink(b, subject ?? p.cta.subject);
  return (
    <section className="pg-cta">
      <div className="wrap pg-cta-inner">
        <h2>{p.cta.h2}</h2>
        <p className="lede">{p.cta.sub}</p>
        <div className="actions">
          <Btn href={mailto(b, subject ?? p.cta.subject, body)}>{primary ?? p.cta.write}</Btn>
          {wa && <Btn variant="secondary" href={wa}>{p.cta.whatsapp}</Btn>}
          <Btn variant="text" href={`/${lang}/configurateur`}>{p.cta.configure}</Btn>
        </div>
      </div>
    </section>
  );
}

function Atelier({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.atelier;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={PHOTOS.showroom} lang={lang} arch />
      <Block h2={c.storyH} tint className="pg-story">
        {c.story.map((para) => <p key={para.slice(0, 24)}>{para}</p>)}
      </Block>
      <Strip photos={[PHOTOS.showroomLadder, PHOTOS.prayerCorner, PHOTOS.artGoldFlowers, PHOTOS.bathRound]} lang={lang} />
      <Cta p={p} lang={lang} />
    </>
  );
}

async function Custom({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages["sur-mesure"];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={PHOTOS.prayerCorner} lang={lang}>
        <div className="actions">
          <Btn href={mailto(b, c.subject)}>{c.send}</Btn>
          <Btn variant="secondary" href={`/${lang}/configurateur`}>{p.cta.configure}</Btn>
        </div>
      </Head>
      <Block h2={c.cutH}>
        <p className="lede">{c.cutSub}</p>
        <ol className="pg-steps">
          {c.cutSteps.map((s) => <li key={s}>{s}</li>)}
        </ol>
      </Block>
      <Cards h2={c.makeH} items={c.make} tint />
      <Strip photos={[PHOTOS.prayerCorner, PHOTOS.organicBrass, PHOTOS.wavyStanding]} lang={lang} />
      <Block h2={c.howH}>
        <p className="lede">{c.how}</p>
      </Block>
      <Block h2={c.filesH} tint className="files">
        <dl className="files-list">
          {c.files.map((f) => (
            <div key={f.t}><dt>{f.t}</dt><dd>{f.d}</dd></div>
          ))}
        </dl>
        <p className="files-note">{c.filesNote}</p>
        <Btn href={mailto(b, c.subject)}>{c.send}</Btn>
      </Block>
      <Cta p={p} lang={lang} subject={c.subject} primary={c.send} />
    </>
  );
}

async function Pros({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages.professionnels;
  const f = proCopy[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={PHOTOS.organicBrass} lang={lang}>
        <div className="actions">
          <Btn href="#devis">{c.ask}</Btn>
        </div>
      </Head>
      <Cards h2={c.forH} items={c.for} />
      <Block>
        <p><Link className="link link--tap" href={`/${lang}/cliniques`}>{c.clinics}</Link></p>
      </Block>
      <Cards h2={c.whyH} items={c.why} numbered tint />
      <section className="pg-block" id="devis" aria-labelledby="devis-h">
        <div className="wrap pro-form-wrap">
          <h2 id="devis-h">{f.formH}</h2>
          <p className="lede">{f.formLede}</p>
          <ProForm email={b.email} lang={lang} whatsapp={b.whatsapp} />
        </div>
      </section>
    </>
  );
}

/** Dental practices and beauty salons (CON-120): the same offer as Professionnels, told for a practice. */
async function Clinics({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages.cliniques;
  const f = proCopy[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={PHOTOS.bathDouble} lang={lang}>
        <div className="actions">
          <Btn href="#devis">{c.ask}</Btn>
        </div>
      </Head>
      <Cards h2={c.forH} items={c.for} />
      <Cards h2={c.whyH} items={c.why} numbered tint />
      <section className="pg-block" id="devis" aria-labelledby="devis-h">
        <div className="wrap pro-form-wrap">
          <h2 id="devis-h">{f.formH}</h2>
          <p className="lede">{f.formLede}</p>
          <ProForm email={b.email} lang={lang} whatsapp={b.whatsapp} business="clinic" />
        </div>
      </section>
    </>
  );
}

async function Showroom({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages.showroom;
  const hours = b.hours[lang];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photo={PHOTOS.showroom} lang={lang}>
        <div className="actions">
          <Btn href={mailto(b, c.subject)}>{c.book}</Btn>
        </div>
      </Head>
      <Block h2={c.archH}>
        <p className="lede">{c.archSub}</p>
      </Block>
      <Cards h2={c.whatH} items={c.what} tint />
      <Strip photos={[PHOTOS.showroomLadder, PHOTOS.organicBrass, PHOTOS.artPeony, PHOTOS.artBlue]} lang={lang} />
      <Block h2={c.whereH} className="visit">
        <dl className="visit-list">
          <div>
            <dt>{c.address}</dt>
            <dd>{b.street ? `${b.street}, ${b.city}` : `${b.city}. ${c.soon}`}</dd>
          </div>
          <div>
            <dt>{c.hours}</dt>
            <dd>{hours ? hours.map((h) => <span key={h}>{h}</span>) : c.soon}</dd>
          </div>
        </dl>
        <p className="visit-bring">{c.bring}</p>
        <div className="actions">
          <Btn href={mailto(b, c.subject)}>{c.book}</Btn>
          {b.mapsUrl && <Btn variant="secondary" href={b.mapsUrl} target="_blank">{c.directions}</Btn>}
        </div>
      </Block>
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
      <Head h1={c.h1} lede={c.lede} lang={lang} />
      <section className="pg-block">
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

async function Delivery({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.livraison;
  // the zones, prices and days the checkout charges, never typed in here (CON-445)
  const s = await getShopSettings();
  const t = shopCopy[lang];
  const pct = (n: number) => Math.round(n * 1000) / 10;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} lang={lang} />
      <Cards h2={c.title} items={c.blocks} />
      <Block h2={c.zonesH}>
        <dl className="care-list" data-zones>
          {s.zones.map((z) => (
            <div key={z.id}>
              <dt>{z.name[lang]}</dt>
              {/* the zone outside Morocco already says "quoted" in its name */}
              <dd>{z.id === "abroad" ? "" : `${z.price ? mad(z.price, lang) : t.cart.free}, `}{c.zoneDays(z.days[0], z.days[1])}</dd>
            </div>
          ))}
        </dl>
        {s.large.pct > 0 && <p className="note">{t.product.largeRule(s.large.over, pct(s.large.pct), s.large.overMore, pct(s.large.pctMore))}</p>}
        <p className="note">{c.zoneNote}</p>
      </Block>
      <Block h2={c.prepH} tint className="prep">
        <ol className="prep-list">
          {c.prep.map((x) => <li key={x}>{x}</li>)}
        </ol>
      </Block>
      <Cta p={p} lang={lang} />
    </>
  );
}

function Care({ p, lang }: { p: PagesDict; lang: Locale }) {
  const c = p.pages.entretien;
  return (
    <>
      <Head h1={c.h1} lede={c.lede} lang={lang} />
      <Block>
        <dl className="care-list">
          {c.items.map((it) => (
            <div key={it.t}><dt>{it.t}</dt><dd>{it.d}</dd></div>
          ))}
        </dl>
      </Block>
      <Cta p={p} lang={lang} />
    </>
  );
}

async function Contact({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages.contact;
  const wa = whatsappLink(b, c.subject);
  const socials = [["Instagram", b.instagram], ["Facebook", b.facebook], ["TikTok", b.tiktok]]
    .filter((x): x is [string, string] => Boolean(x[1]));
  return (
    <>
      <Head h1={c.h1} lede={c.lede} lang={lang} />
      <section className="pg-block">
        <div className="wrap contact-grid">
          <ContactChoice
            legend={c.choose} ways={c.ways}
            forms={{
              pro: <><h2>{c.proH}</h2><ProForm email={b.email} lang={lang} whatsapp={b.whatsapp} /></>,
              commande: <ContactForm c={c} email={b.email} lang={lang} whatsapp={b.whatsapp} />,
            }}
          />
          <aside className="contact-direct">
            <h2>{c.oneH}</h2>
            <p>{c.one}</p>
            <p className="contact-one">
              <Link className="link link--tap" href={`/${lang}/catalogue`}>{shopCopy[lang].nav.shop}</Link>
              <Link className="link link--tap" href={`/${lang}/creer`}>{shopCopy[lang].cart.emptyCreate}</Link>
              <Link className="link link--tap" href={`/${lang}/photo`}>{shopCopy[lang].nav.photo}</Link>
            </p>
            <h2>{c.directH}</h2>
            <dl>
              <div>
                <dt>{c.call}</dt>
                <dd>{b.phones.map((n) => <a key={n} href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>)}</dd>
              </div>
              {wa && (
                <div><dt>WhatsApp</dt><dd><a href={wa}>{p.cta.whatsapp}</a></dd></div>
              )}
              <div>
                <dt>{c.write}</dt>
                <dd><a href={mailto(b, c.subject)}>{b.email}</a></dd>
              </div>
              {b.street && (
                <div>
                  <dt>{p.pages.showroom.address}</dt>
                  <dd>
                    {b.mapsUrl ? <a href={b.mapsUrl} rel="noopener" target="_blank">{`${b.street}, ${b.city}`}</a> : `${b.street}, ${b.city}`}
                  </dd>
                </div>
              )}
              {b.hours[lang] && (
                <div>
                  <dt>{p.pages.showroom.hours}</dt>
                  <dd>{b.hours[lang]!.map((h) => <span key={h} className="contact-hours">{h}</span>)}</dd>
                </div>
              )}
              <div>
                <dt>{c.follow}</dt>
                <dd>{socials.map(([name, href]) => <a key={name} href={href} rel="noopener" target="_blank">{name}</a>)}</dd>
              </div>
            </dl>
            <p className="contact-dm">{c.dm}</p>
          </aside>
        </div>
      </section>
    </>
  );
}

const bodies: Record<PageId, (props: { p: PagesDict; lang: Locale }) => ReactNode | Promise<ReactNode>> = {
  atelier: Atelier,
  "sur-mesure": Custom,
  professionnels: Pros,
  cliniques: Clinics,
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
