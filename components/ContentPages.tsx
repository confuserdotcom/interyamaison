import Link from "@/components/site/Link";
import type { ReactNode } from "react";
import { Btn } from "@/components/site/Btn";
import { Pic } from "@/components/site/Pic";
import { Title } from "@/components/site/Title";
import { mailto, whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { type PageId, type PagesDict, pages } from "@/lib/pages";
import { AMBIANCE, PHOTOS, type Photo, roomPhotos } from "@/lib/photos";
import { galleryCopy } from "@/lib/gallery/words";
import type { Locale } from "@/lib/site";
import { shopCopy } from "@/lib/shop/copy";
import { getShopSettings } from "@/lib/shop/data";
import { mad } from "@/lib/shop/money";
import { BeforeAfter } from "./looks/BeforeAfter";
import { ContactChoice } from "./ContactChoice";
import { ContactForm } from "./ContactForm";
import { ProForm } from "./ProForm";
import { proCopy } from "@/lib/proCopy";

type Item = { t: string; d: string };

/**
 * The top of every content page, set like the home page's sections (CON-458): the title in the middle, then the
 * picture edge to edge. One picture is shown wide, three stand side by side (a row to swipe on a phone).
 */
export function Head({ h1, lede, photos = [], lang, children }: { h1: string; lede: string; photos?: Photo[]; lang: Locale; children?: ReactNode }) {
  const wide = photos.length === 1;
  return (
    <header className="pg-head" data-photos={photos.length || undefined}>
      <div className="wrap pg-head-copy">
        <Title as="h1" lines={[h1]} align="center" />
        <p className="lede">{lede}</p>
        {children}
      </div>
      {photos.length > 0 && (
        <div className={wide ? "pg-wide" : "pg-trio"} data-enter {...(wide ? {} : { tabIndex: 0, role: "group", "aria-label": h1 })}>
          {photos.map((ph, i) => <Pic key={ph.src} src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes={wide ? "100vw" : "(min-width:701px) 34vw, 78vw"} priority={i === 0} />)}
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

/** Cards that open on a picture, edge to edge like the home page's shelf; a row to swipe on a phone. */
export function PicCards({ id, h2, sub, items, lang, numbered = false, note = false }: { id: string; h2: string; sub?: string; items: { photo: Photo; t?: string; d: string; href?: string }[]; lang: Locale; numbered?: boolean; note?: boolean }) {
  const List = numbered ? "ol" : "ul";
  return (
    <section className="pg-block pg-pics" aria-labelledby={id}>
      <div className="wrap pg-pics-head"><Title id={id} lines={[h2]} align="center" />{sub && <p className="lede">{sub}</p>}</div>
      <List className="pg-pics-row" style={{ "--n": items.length > 4 ? 3 : items.length } as React.CSSProperties}>
        {items.map((it, i) => {
          const body = <><Pic src={it.photo.src} alt={it.photo.alt[lang]} w={it.photo.w} h={it.photo.h} sizes="(min-width:701px) 34vw, 78vw" />{it.t && <h3>{it.t}</h3>}<p>{it.d}</p></>;
          return <li key={it.photo.src} data-n={numbered ? i + 1 : undefined}>{it.href ? <Link href={it.href}>{body}</Link> : body}</li>;
        })}
      </List>
      {/* said in plain sight where a visitor could take the picture for the atelier itself */}
      {note && <p className="looks-note pg-note">{lang === "fr" ? "Images d’ambiance." : "Ambiance pictures."}</p>}
    </section>
  );
}

/** A row of pictures, edge to edge, no captions. */
export function Strip({ photos, lang }: { photos: Photo[]; lang: Locale }) {
  const four = photos.slice(0, 4);
  return (
    <section className="pg-strip" style={{ "--n": four.length } as React.CSSProperties}>
      {four.map((ph) => <Pic key={ph.src} src={ph.src} alt={ph.alt[lang]} w={ph.w} h={ph.h} sizes="(min-width:701px) 25vw, 50vw" />)}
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
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.bench]} lang={lang} />
      <PicCards id="story-h" h2={c.storyH} lang={lang} note numbered items={[AMBIANCE.drawing, AMBIANCE.cnc, AMBIANCE.hanging].map((photo, i) => ({ photo, d: c.story[i] }))} />
      <Strip photos={[AMBIANCE.corner, PHOTOS.handsLight, PHOTOS.handsWood, AMBIANCE.samples]} lang={lang} />
      <Block className="pg-more">
        <div className="actions">
          <Btn href={`/${lang}/realisations`}>{galleryCopy[lang].title}</Btn>
          <Btn variant="secondary" href={`/${lang}/showroom`}>{p.pages.showroom.h1}</Btn>
        </div>
      </Block>
      <Cta p={p} lang={lang} />
    </>
  );
}

async function Custom({ p, lang }: { p: PagesDict; lang: Locale }) {
  const b = await getBusiness();
  const c = p.pages["sur-mesure"];
  return (
    <>
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.fretwork]} lang={lang}>
        <div className="actions">
          <Btn href={mailto(b, c.subject)}>{c.send}</Btn>
          <Btn variant="secondary" href={`/${lang}/configurateur`}>{p.cta.configure}</Btn>
        </div>
      </Head>
      <PicCards id="cut-h" h2={c.cutH} sub={c.cutSub} lang={lang} numbered items={[AMBIANCE.drawing, AMBIANCE.cnc, roomPhotos.commerces[2]].map((photo, i) => ({ photo, t: c.cutSteps[i], d: c.cutWords[i] }))} />
      <Cards h2={c.makeH} items={c.make} tint />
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
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.lobby]} lang={lang}>
        <div className="actions">
          <Btn href="#devis">{c.ask}</Btn>
        </div>
      </Head>
      <PicCards id="for-h" h2={c.forH} lang={lang} items={[
        ...[AMBIANCE.hotelBath, AMBIANCE.salon, AMBIANCE.cafe, AMBIANCE.office, AMBIANCE.plans].map((photo, i) => ({ photo, ...c.for[i] })),
        { photo: AMBIANCE.clinic, t: p.pages.cliniques.title, d: c.clinics, href: `/${lang}/cliniques` },
      ]} />
      <BeforeAfter lang={lang} pairs={["commerce"]} />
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
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.clinic]} lang={lang}>
        <div className="actions">
          <Btn href="#devis">{c.ask}</Btn>
        </div>
      </Head>
      <PicCards id="for-h" h2={c.forH} lang={lang} items={[AMBIANCE.care, roomPhotos.chambre[1], AMBIANCE.bright, AMBIANCE.waiting].map((photo, i) => ({ photo, ...c.for[i] }))} />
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
  // WhatsApp opens on every phone and computer; an e-mail link opened whatever the visitor's computer has for e-mail, or nothing
  const wa = whatsappLink(b, c.hello) ?? mailto(b, c.subject);
  return (
    <>
      {/* the middle and right pictures are the place itself: whoever comes in must recognise it */}
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.samples, PHOTOS.showroom, PHOTOS.showroomLadder]} lang={lang}>
        <div className="actions">
          <Btn href={wa} target={b.whatsapp ? "_blank" : undefined}>{c.book}</Btn>
        </div>
      </Head>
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
          <Btn href={wa} target={b.whatsapp ? "_blank" : undefined}>{c.book}</Btn>
          {b.mapsUrl && <Btn variant="secondary" href={b.mapsUrl} target="_blank">{c.directions}</Btn>}
        </div>
        <p className="visit-or"><span>{c.or}</span>{b.phones.map((n) => <a key={n} className="link" href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>)}<a className="link" href={mailto(b, c.subject)}>{b.email}</a></p>
      </Block>
      <PicCards id="what-h" h2={c.whatH} sub={c.archSub} lang={lang} note items={[AMBIANCE.plans, roomPhotos["salle-de-bain"][0], AMBIANCE.drawing].map((photo, i) => ({ photo, ...c.what[i] }))} />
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
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.crate]} lang={lang} />
      <Cards h2={c.howH} items={c.blocks} />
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
      <Head h1={c.h1} lede={c.lede} photos={[AMBIANCE.wiping]} lang={lang} />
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
