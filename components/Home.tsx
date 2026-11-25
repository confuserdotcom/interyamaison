import Link from "next/link";
import { Box, Camera, MessagesSquare, Store } from "lucide-react";
import type { ReactNode } from "react";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { articles } from "@/lib/journal";
import { PHOTOS } from "@/lib/photos";
import { CATEGORIES } from "@/lib/shop/catalog";
import { getProducts, getReviews, getShopSettings } from "@/lib/shop/data";
import type { Locale } from "@/lib/site";
import { LeadForm } from "./shop/LeadForm";
import { ArrowLink, Eyebrow, ProductCard, Stars, TrustList } from "./shop/ui";

/** a heading in capitals where one letter turns to italic script, as in the brand book */
export const Sw = ({ children }: { children: ReactNode }) => <em className="sw">{children}</em>;

const C = {
  fr: {
    hero: { h1: [<>Matière.</>, <><Sw>L</Sw>umière.</>, <>Mesure.</>], lede: "Interya est un atelier de décoration à Oujda. Miroirs, néons, bois, papier peint et tableaux : prêts à poser, ou faits sur mesure pour votre mur.", shop: "Voir le catalogue", create: "Créer ma pièce en 3D", photo: "J’ai une photo" },
    cats: { eyebrow: "Catalogue", h2: <>Six façons d’<Sw>h</Sw>abiller un mur</> },
    picks: { eyebrow: "Pièces choisies", h2: <>Ce qu’on <Sw>p</Sw>ose le plus</>, all: "Tout le catalogue" },
    see: {
      eyebrow: "Avant d’acheter", h2: <>Voir chez vous, <Sw>a</Sw>vant de décider</>, lede: "On fabrique sur mesure, alors on vous montre le résultat avant : en 3D, à partir de votre photo, ou au showroom.",
      items: [
        { t: "Composer en 3D", d: "Forme, taille, finition, lumière : la pièce dans une pièce comme la vôtre, avec son prix.", href: "creer" },
        { t: "Envoyer une photo", d: "Un miroir vu sur Pinterest, un logo, un dessin : on le reconnaît et on le reconstruit.", href: "photo" },
        { t: "Être conseillé", d: "Trois questions, ou une conversation avec notre conseiller, pour la bonne taille.", href: "conseil" },
        { t: "Venir au showroom", d: "Toucher les cadres, voir les néons allumés, repartir avec un devis.", href: "showroom" },
      ],
      go: "Commencer",
    },
    atelier: { eyebrow: "L’atelier", h2: <>Fait <Sw>à</Sw> la main, à Oujda</>, p: "On mesure votre mur, on coupe le verre, on plie le néon, on découpe le bois et on pose. Une seule équipe du croquis à la pose : si quelque chose ne va pas, c’est nous qui revenons.", more: "Découvrir l’atelier" },
    buy: { eyebrow: "Acheter sereinement", h2: <>Tout est <Sw>c</Sw>lair avant de commander</>, reviews: "Ils nous ont fait confiance", sample: "Exemples d’avis, en attendant les avis réels." },
    journal: { eyebrow: "Journal", h2: <>Notes de l’<Sw>a</Sw>telier</> },
    contact: { eyebrow: "Contact", h2: <>Commençons une <Sw>c</Sw>onversation</>, p: "Parlez-nous de votre mur, de vos idées, de vos envies. On vous rappelle et on vous guide pour la suite." },
  },
  en: {
    hero: { h1: [<>Material.</>, <><Sw>L</Sw>ight.</>, <>Measure.</>], lede: "Interya is a décor atelier in Oujda. Mirrors, neon, wood, wallpaper and art: ready to hang, or made to measure for your wall.", shop: "Browse the shop", create: "Design my piece in 3D", photo: "I have a photo" },
    cats: { eyebrow: "Shop", h2: <>Six ways to <Sw>d</Sw>ress a wall</> },
    picks: { eyebrow: "Selected pieces", h2: <>What we <Sw>h</Sw>ang the most</>, all: "Whole shop" },
    see: {
      eyebrow: "Before you buy", h2: <>See it at home, <Sw>b</Sw>efore you decide</>, lede: "We make to measure, so we show you the result first: in 3D, from your photo, or in the showroom.",
      items: [
        { t: "Design in 3D", d: "Shape, size, finish, light: the piece in a room like yours, with its price.", href: "creer" },
        { t: "Send a photo", d: "A mirror from Pinterest, a logo, a drawing: we recognise it and rebuild it.", href: "photo" },
        { t: "Get advice", d: "Three questions, or a chat with our advisor, for the right size.", href: "conseil" },
        { t: "Visit the showroom", d: "Touch the frames, see the neon lit, leave with a quote.", href: "showroom" },
      ],
      go: "Start",
    },
    atelier: { eyebrow: "The atelier", h2: <>Made <Sw>b</Sw>y hand, in Oujda</>, p: "We measure your wall, cut the glass, bend the neon, cut the wood and hang it. One team from sketch to wall: if something is wrong, we are the ones who come back.", more: "Discover the atelier" },
    buy: { eyebrow: "Buy with confidence", h2: <>Everything is <Sw>c</Sw>lear before you order</>, reviews: "They trusted us", sample: "Sample reviews, until the real ones are in." },
    journal: { eyebrow: "Journal", h2: <>Notes from the <Sw>a</Sw>telier</> },
    contact: { eyebrow: "Contact", h2: <>Let’s begin a <Sw>c</Sw>onversation</>, p: "Tell us about your wall, your ideas, what you would like. We call you back and guide you through the next steps." },
  },
};

const seeIcons = [Box, Camera, MessagesSquare, Store];
const journalPhotos = [PHOTOS.bathPebble, PHOTOS.artGoldFlowers, PHOTOS.showroomLadder, PHOTOS.bathDouble];

export async function Home({ lang }: { lang: Locale }) {
  const c = C[lang];
  const home = `/${lang}`;
  const [products, { reviews, sample }, settings, b] = await Promise.all([getProducts(), getReviews(), getShopSettings(), getBusiness()]);
  const picks = products.filter((p) => p.featured).slice(0, 6);
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour Interya, j’ai un projet :" : "Hello Interya, I have a project:");
  const avg = reviews.reduce((n, r) => n + r.rating, 0) / Math.max(1, reviews.length);

  return (
    <>
      <section className="hx" aria-labelledby="hx-h">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="hx-bg" src={PHOTOS.showroom.src} alt="" width={PHOTOS.showroom.w} height={PHOTOS.showroom.h} fetchPriority="high" />
        <div className="wrap hx-in">
          <h1 id="hx-h" className="hx-h">
            {c.hero.h1.map((line, i) => <span key={i} className={`hx-l hx-l${i}`}>{line}</span>)}
          </h1>
          <div className="hx-side">
            <p>{c.hero.lede}</p>
            <ArrowLink href={`${home}/catalogue`}>{c.hero.shop}</ArrowLink>
            <ArrowLink href={`${home}/creer`}>{c.hero.create}</ArrowLink>
            <ArrowLink href={`${home}/photo`}>{c.hero.photo}</ArrowLink>
          </div>
        </div>
      </section>

      <section className="ed" aria-labelledby="cats-h">
        <div className="wrap">
          <header className="ed-head center">
            <Eyebrow>{c.cats.eyebrow}</Eyebrow>
            <h2 id="cats-h" className="caps">{c.cats.h2}</h2>
          </header>
          <ul className="cats">
            {CATEGORIES.map((cat, i) => (
              <li key={cat.id}>
                <Link href={`${home}/catalogue/${cat.id}`} className="cat">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cat.cover.src} alt="" width={cat.cover.w} height={cat.cover.h} loading="lazy" />
                  <span className="cat-n">{String(i + 1).padStart(2, "0")}</span>
                  <span className="cat-name">{cat.name[lang]}</span>
                  <span className="cat-line">{cat.line[lang]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ed ed-tight" aria-labelledby="picks-h">
        <div className="wrap">
          <header className="ed-head split">
            <div>
              <Eyebrow>{c.picks.eyebrow}</Eyebrow>
              <h2 id="picks-h" className="caps">{c.picks.h2}</h2>
            </div>
            <ArrowLink href={`${home}/catalogue`}>{c.picks.all}</ArrowLink>
          </header>
          <div className="pgrid pgrid-3">
            {picks.map((p) => <ProductCard key={p.slug} p={p} lang={lang} />)}
          </div>
        </div>
      </section>

      <section className="dark-band" aria-labelledby="see-h">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="dark-bg" src={PHOTOS.bathOrganic.src} alt="" width={PHOTOS.bathOrganic.w} height={PHOTOS.bathOrganic.h} loading="lazy" />
        <div className="wrap see">
          <div className="see-copy">
            <Eyebrow>{c.see.eyebrow}</Eyebrow>
            <h2 id="see-h" className="caps">{c.see.h2}</h2>
            <p>{c.see.lede}</p>
          </div>
          <ol className="see-cards">
            {c.see.items.map((it, i) => {
              const Icon = seeIcons[i];
              return (
                <li key={it.t}>
                  <Link href={`${home}/${it.href}`}>
                    <span className="see-n">{String(i + 1).padStart(2, "0")}</span>
                    <Icon aria-hidden="true" strokeWidth={1} />
                    <h3>{it.t}</h3>
                    <p>{it.d}</p>
                    <span className="see-go">{c.see.go} →</span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <section className="ed" aria-labelledby="at-h">
        <div className="wrap about">
          <div className="about-copy">
            <Eyebrow>{c.atelier.eyebrow}</Eyebrow>
            <h2 id="at-h" className="caps">{c.atelier.h2}</h2>
            <p>{c.atelier.p}</p>
            <ArrowLink href={`${home}/atelier`}>{c.atelier.more}</ArrowLink>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="about-a" src={PHOTOS.wavyStanding.src} alt={PHOTOS.wavyStanding.alt[lang]} width={PHOTOS.wavyStanding.w} height={PHOTOS.wavyStanding.h} loading="lazy" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="about-b" src={PHOTOS.prayerCorner.src} alt={PHOTOS.prayerCorner.alt[lang]} width={PHOTOS.prayerCorner.w} height={PHOTOS.prayerCorner.h} loading="lazy" />
        </div>
      </section>

      <section className="ed ed-cream" aria-labelledby="buy-h">
        <div className="wrap buy">
          <div>
            <Eyebrow>{c.buy.eyebrow}</Eyebrow>
            <h2 id="buy-h" className="caps">{c.buy.h2}</h2>
            <TrustList lang={lang} s={settings} />
          </div>
          <div className="reviews">
            <p className="reviews-avg"><Stars n={Math.round(avg)} label={`${avg.toFixed(1)} / 5`} /> <span>{avg.toFixed(1)} / 5 · {reviews.length}</span></p>
            {reviews.slice(0, 3).map((r) => (
              <figure key={r.author + r.body.slice(0, 10)} className="review">
                <blockquote>“{r.body}”</blockquote>
                <figcaption>{r.author}{r.city ? `, ${r.city}` : ""} <Stars n={r.rating} label={`${r.rating} / 5`} /></figcaption>
              </figure>
            ))}
            {sample && <p className="note">{c.buy.sample}</p>}
          </div>
        </div>
      </section>

      <section className="ed" aria-labelledby="jr-h">
        <div className="wrap">
          <header className="ed-head center">
            <Eyebrow>{c.journal.eyebrow}</Eyebrow>
            <h2 id="jr-h" className="caps">{c.journal.h2}</h2>
          </header>
          <ul className="jgrid">
            {articles.slice(0, 4).map((a, i) => (
              <li key={a.slug} className={`j${i}`}>
                <Link href={`${home}/journal/${a.slug}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={journalPhotos[i].src} alt="" width={journalPhotos[i].w} height={journalPhotos[i].h} loading="lazy" />
                  <span>{a.title[lang]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ed contact-band" aria-labelledby="ct-h" id="contact">
        <div className="wrap contact-grid">
          <div>
            <Eyebrow>{c.contact.eyebrow}</Eyebrow>
            <h2 id="ct-h" className="caps">{c.contact.h2}</h2>
            <p>{c.contact.p}</p>
          </div>
          <LeadForm lang={lang} whatsapp={wa} />
        </div>
      </section>
    </>
  );
}

