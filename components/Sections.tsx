import { arch, ellipse, line, poly, rect, rotate } from "@/lib/sketch";
import { CONTACT_EMAIL, type Dict, type Locale, locales } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
import { Rise } from "./Rise";
import { Sk } from "./Sk";

export function Nav({ t, lang, path = "" }: { t: Dict; lang: Locale; path?: string }) {
  const home = `/${lang}`;
  return (
    <header className="nav">
      <div className="wrap nav-row">
        <a className="brand" href={`/${lang}`} aria-label="Interya Maison">
          <svg viewBox="0 0 26 34" aria-hidden="true">
            <Sk pts={arch(13, 17, 20, 28, 28)} closed seed={5} amp={0.5} w={1.8} c="var(--brass-ink)" />
          </svg>
          Interya Maison
        </a>
        <nav aria-label="Principal">
          <a href={`${home}#commander`}>{t.nav.ways}</a>
          <a href={`${home}/configurateur`}>{t.nav.custom}</a>
          <a href={`${home}#pieces`}>{t.nav.rooms}</a>
        </nav>
        <div className="nav-end">
          <LangSwitch lang={lang} label={t.footer.lang} path={path} />
          <a className="btn btn-small" href={`${home}#rendez-vous`}>{t.nav.book}</a>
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

export function Book({ t }: { t: Dict }) {
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.book.subject)}`;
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

export function Footer({ t, lang, path = "" }: { t: Dict; lang: Locale; path?: string }) {
  return (
    <footer className="footer">
      <div className="wrap footer-row">
        <p className="brand">Interya Maison</p>
        <p>{t.footer.place}</p>
        <LangSwitch lang={lang} label={t.footer.lang} path={path} />
        <p>© 2026 Interya Maison. {t.footer.rights}</p>
      </div>
    </footer>
  );
}
