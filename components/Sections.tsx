import { arch, ellipse, line, poly, rect, rotate } from "@/lib/sketch";
import { mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { pages } from "@/lib/pages";
import { journalCopy } from "@/lib/journal";
import { roomPages, roomSlugs } from "@/lib/roomPages";
import { type Dict, type Locale, locales } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { LegalLinks } from "./Legal";
import { Menu } from "./Menu";
import { Rise } from "./Rise";
import { Sk } from "./Sk";

export function Nav({ t, lang, path = "" }: { t: Dict; lang: Locale; path?: string }) {
  const home = `/${lang}`;
  const p = pages[lang];
  const links: [string, string][] = [
    [`${home}/configurateur`, p.nav.configure],
    [`${home}/pieces`, t.nav.rooms],
    [`${home}/sur-mesure`, p.nav.custom],
    [`${home}/atelier`, p.nav.atelier],
    [`${home}/professionnels`, p.nav.pros],
  ];
  // a room page counts as being in the rooms section
  const here = (href: string) => {
    const at = `${home}${path}`;
    return at === href || ((href.endsWith("/pieces") || href.endsWith("/journal")) && at.startsWith(`${href}/`)) ? "page" : undefined;
  };
  return (
    <header className="nav">
      <div className="wrap nav-row">
        <a className="brand brand-logo" href={home} aria-label="Interya">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/interya-horizontal-gold.svg" alt="" width={166} height={40} />
        </a>
        <nav aria-label={lang === "fr" ? "Principal" : "Main"}>
          {links.map(([href, label]) => (
            <a key={href} href={href} aria-current={here(href)}>{label}</a>
          ))}
        </nav>
        <div className="nav-end">
          <LangSwitch lang={lang} label={t.footer.lang} path={path} />
          <a className="btn btn-small nav-cta" href={`${home}/showroom`}>{p.nav.book}</a>
          <Menu label={p.nav.menu}>
            {links.map(([href, label]) => (
              <a key={href} href={href} aria-current={here(href)}>{label}</a>
            ))}
            <a href={`${home}/showroom`} aria-current={here(`${home}/showroom`)}>{p.nav.showroom}</a>
            <a href={`${home}/journal`} aria-current={here(`${home}/journal`)}>{journalCopy[lang].title}</a>
            <a href={`${home}/faq`} aria-current={here(`${home}/faq`)}>{p.pages.faq.title}</a>
            <a href={`${home}/contact`} aria-current={here(`${home}/contact`)}>{p.pages.contact.title}</a>
            <a className="btn" href={`${home}/showroom`}>{t.nav.book}</a>
          </Menu>
        </div>
      </div>
    </header>
  );
}

function LangSwitch({ lang, label, path = "" }: { lang: Locale; label: string; path?: string }) {
  return (
    <p className="lang" aria-label={label}>
      {locales.map((l) => (
        <a key={l} href={`/${l}${path}`} hrefLang={l} aria-current={l === lang ? "true" : undefined}>
          {l.toUpperCase()}
        </a>
      ))}
    </p>
  );
}

const waysArt = [
  // ready to hang: a mirror with its tag
  <>
    <Sk pts={arch(50, 62, 56, 86, 36)} closed seed={1} amp={0.9} fill="var(--sky)" i={0} />
    <Sk pts={line([78, 36], [96, 58])} seed={2} w={1.4} double={false} i={2} />
    <Sk pts={rotate(rect(100, 76, 26, 34, 4, 24), 14, 100, 76)} closed seed={3} amp={0.7} fill="var(--butter)" w={1.8} double={false} i={3} />
  </>,
  // made to measure: set square and pencil
  <>
    <Sk pts={poly([[18, 102], [98, 102], [18, 28]], true)} closed seed={4} amp={0.9} fill="var(--sage)" i={0} />
    <Sk pts={line([34, 102], [34, 92])} seed={5} w={1.4} double={false} i={2} />
    <Sk pts={line([50, 102], [50, 92])} seed={6} w={1.4} double={false} i={2} />
    <Sk pts={line([66, 102], [66, 92])} seed={7} w={1.4} double={false} i={2} />
    <Sk pts={line([62, 22], [106, 66])} seed={8} w={8} c="var(--butter)" double={false} i={3} />
    <Sk pts={line([62, 22], [106, 66])} seed={8} w={1.5} amp={2} i={3} />
  </>,
  // trade: a series
  <>
    <Sk pts={rect(26, 58, 30, 62, 3, 28)} closed seed={9} amp={0.8} fill="var(--blush)" i={0} />
    <Sk pts={arch(62, 58, 30, 62, 28)} closed seed={10} amp={0.8} fill="var(--sky)" i={1} />
    <Sk pts={ellipse(97, 58, 15, 31, 24)} closed seed={11} amp={0.8} fill="var(--butter)" i={2} />
    <Sk pts={line([8, 104], [114, 104])} seed={12} w={1.6} c="var(--muted)" i={3} />
  </>,
];

export function Ways({ t }: { t: Dict }) {
  return (
    <section className="ways" id="commander">
      <i className="mark" data-thread="page" style={{ left: "50%", top: "0%" }} />
      <i className="mark" data-thread="page" style={{ left: "97%", top: "34%" }} />
      <i className="mark" data-thread="page" data-loop style={{ left: "70%", top: "90%" }} />
      <div className="wrap">
        <Rise text={t.ways.h2} />
        <DrawOnView className="ways-grid">
          {t.ways.items.map((it, i) => (
            <a key={it.t} className={`card tint-${i}`} href={it.href}>
              <svg viewBox="0 0 120 120" aria-hidden="true">{waysArt[i]}</svg>
              <h3>{it.t}</h3>
              <p>{it.d}</p>
              <span className="link">{it.a}</span>
            </a>
          ))}
        </DrawOnView>
      </div>
    </section>
  );
}

export async function Book({ t }: { t: Dict }) {
  const b = await getBusiness();
  const mail = mailto(b, t.book.subject);
  return (
    <section className="book" id="rendez-vous">
      <i className="mark" data-thread="page" style={{ left: "50%", top: "0%" }} />
      <i className="mark" data-thread="page" data-loop style={{ left: "30%", top: "9%" }} />
      <i className="mark" data-thread="page" style={{ left: "17%", top: "58%" }} />
      <i className="mark" data-thread="page" style={{ left: "38%", top: "86%" }} />
      <i className="mark" data-thread="page" style={{ left: "63%", top: "84%" }} />
      <div className="wrap book-inner">
        <Rise text={t.book.h2} />
        <p className="lede">{t.book.sub}</p>
        <ul className="modes">
          {t.book.modes.map((m, i) => (
            <li key={m} className={`hand tint-${i}`}>{m}</li>
          ))}
        </ul>
        <a className="btn btn-big" href={mail}>{t.book.cta}</a>
        <p className="pay">{t.book.pay}</p>
      </div>
    </section>
  );
}

export async function Footer({ t, lang, path = "" }: { t: Dict; lang: Locale; path?: string }) {
  const b = await getBusiness();
  const p = pages[lang];
  const r = roomPages[lang];
  const home = `/${lang}`;
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="footer-logo" src="/brand/interya-horizontal-white.svg" alt="Interya" width={190} height={45} />
          <p>{t.footer.place}</p>
          <a className="footer-write" href={mailto(b, p.cta.subject)}>{p.footer.write}</a>
          {b.phones.map((n) => (
            <a key={n} href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>
          ))}
          <p className="footer-social">
            {([["Instagram", b.instagram], ["Facebook", b.facebook], ["TikTok", b.tiktok]] as const)
              .filter(([, href]) => href)
              .map(([name, href]) => <a key={name} href={href!} rel="noopener" target="_blank">{name}</a>)}
          </p>
        </div>
        <nav aria-label={r.index.title} className="footer-col">
          <p className="footer-h">{t.nav.rooms}</p>
          {roomSlugs.map((slug) => (
            <a key={slug} href={`${home}/pieces/${slug}`}>{r.rooms[slug].h1}</a>
          ))}
          <a href={`${home}/journal`}>{journalCopy[lang].title}</a>
        </nav>
        {p.footer.cols.map((col) => (
          <nav key={col.h} aria-label={col.h} className="footer-col">
            <p className="footer-h">{col.h}</p>
            {col.h === p.footer.cols[1].h && <a href={`${home}/configurateur`}>{p.footer.configure}</a>}
            {col.links.map((id) => (
              <a key={id} href={`${home}/${id}`}>{p.pages[id].title}</a>
            ))}
          </nav>
        ))}
      </div>
      <div className="wrap footer-row">
        <LangSwitch lang={lang} label={t.footer.lang} path={path} />
        <LegalLinks lang={lang} />
        <p>© 2026 Interya. {t.footer.rights}</p>
      </div>
    </footer>
  );
}
