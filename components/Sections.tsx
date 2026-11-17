import { arch, blob, ellipse, line, poly, rect, rotate, scale } from "@/lib/sketch";
import { CONTACT_EMAIL, type Dict, type Locale, locales } from "@/lib/site";
import { DrawOnView } from "./DrawOnView";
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
        <h2>{t.ways.h2}</h2>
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

const glints = (x: number, y: number, s = 1) => (
  <>
    <Sk pts={line([x, y + 22 * s], [x + 22 * s, y])} seed={81} w={1.6} c="#fff" double={false} i={6} />
    <Sk pts={line([x + 6 * s, y + 40 * s], [x + 38 * s, y + 8 * s])} seed={82} w={2.4} c="#fff" double={false} i={7} />
  </>
);

const roomsArt = [
  // hallway
  <>
    <Sk pts={blob(184, 172, 150, 142, 60, 2)} fill="var(--blush)" w={0} i={0} />
    <Sk pts={arch(180, 150, 112, 184, 48)} closed seed={1} fill="var(--sky)" solid i={1} />
    <Sk pts={scale(arch(180, 150, 112, 184, 48), 0.86, 180, 150)} closed seed={2} c="var(--brass)" w={3} double={false} i={3} />
    {glints(150, 112)}
    <Sk pts={line([66, 286], [294, 286])} seed={3} i={4} />
    <Sk pts={line([74, 298], [286, 298])} seed={4} double={false} i={4} />
    <Sk pts={line([94, 299], [89, 360])} seed={5} i={5} />
    <Sk pts={line([266, 299], [271, 360])} seed={6} i={5} />
    <Sk pts={line([250, 244], [243, 206])} seed={7} w={1.5} double={false} i={7} />
    <Sk pts={line([250, 244], [256, 192])} seed={8} w={1.5} double={false} i={7} />
    <Sk pts={line([250, 244], [266, 210])} seed={9} w={1.5} double={false} i={7} />
    <Sk pts={ellipse(242, 200, 7, 7, 12)} closed seed={10} amp={0.5} fill="var(--butter)" solid w={1.5} double={false} i={8} />
    <Sk pts={ellipse(257, 186, 7, 7, 12)} closed seed={11} amp={0.5} fill="var(--blush)" solid w={1.5} double={false} i={8} />
    <Sk pts={ellipse(268, 205, 6, 6, 12)} closed seed={12} amp={0.5} fill="var(--butter)" solid w={1.5} double={false} i={8} />
    <Sk pts={blob(250, 264, 15, 22, 20, 3)} closed seed={13} amp={0.6} fill="var(--butter)" solid i={6} />
    <Sk pts={line([28, 361], [332, 361])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
  // bathroom
  <>
    <Sk pts={blob(180, 168, 152, 140, 60, 8)} fill="var(--sage)" w={0} i={0} />
    <Sk pts={ellipse(180, 138, 94, 94, 44)} closed seed={1} c="var(--butter)" w={13} double={false} amp={2} i={1} />
    <Sk pts={ellipse(180, 138, 78, 78, 44)} closed seed={2} fill="var(--sky)" solid i={2} />
    {glints(146, 104)}
    <Sk pts={poly([[124, 262], [134, 280], [158, 290], [202, 290], [226, 280], [236, 262]])} seed={3} fill="#fff" solid i={4} />
    <Sk pts={line([120, 262], [240, 262])} seed={4} i={4} />
    <Sk pts={poly([[180, 262], [180, 236], [202, 236], [202, 247]])} seed={5} c="var(--brass)" w={3} double={false} i={5} />
    <Sk pts={line([56, 291], [304, 291])} seed={6} i={5} />
    <Sk pts={line([56, 305], [304, 305])} seed={7} double={false} i={5} />
    <Sk pts={line([78, 306], [78, 360])} seed={8} i={6} />
    <Sk pts={line([282, 306], [282, 360])} seed={9} i={6} />
    <Sk pts={ellipse(262, 258, 9, 9, 12)} closed seed={10} amp={0.5} fill="var(--sky)" solid w={1.4} double={false} i={8} />
    <Sk pts={ellipse(278, 240, 6, 6, 12)} closed seed={11} amp={0.4} fill="var(--sky)" solid w={1.4} double={false} i={9} />
    <Sk pts={ellipse(268, 224, 4, 4, 10)} closed seed={12} amp={0.3} w={1.4} double={false} i={10} />
    <Sk pts={line([28, 361], [332, 361])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
  // living room
  <>
    <Sk pts={blob(180, 170, 154, 142, 60, 11)} fill="var(--sky)" w={0} i={0} />
    <Sk pts={rect(180, 118, 152, 122, 3, 48)} closed seed={1} c="#7A5238" w={3.4} fill="#fff" solid i={1} />
    <Sk pts={rect(180, 118, 110, 82, 2, 40)} closed seed={2} w={1.4} double={false} c="var(--muted)" i={2} />
    <Sk pts={ellipse(204, 104, 13, 13, 16)} closed seed={3} amp={0.6} fill="var(--butter)" solid w={0} i={3} />
    <Sk pts={poly([[128, 156], [152, 128], [176, 142], [204, 122], [232, 156]], true)} closed seed={4} amp={0.8} fill="var(--sage)" solid w={0} i={3} />
    <Sk pts={rect(180, 262, 232, 72, 18, 56)} closed seed={5} fill="var(--blush)" solid i={4} />
    <Sk pts={rect(180, 302, 252, 44, 12, 56)} closed seed={6} fill="var(--blush)" solid i={5} />
    <Sk pts={rect(58, 290, 34, 72, 14, 36)} closed seed={7} fill="var(--blush)" solid i={5} />
    <Sk pts={rect(302, 290, 34, 72, 14, 36)} closed seed={8} fill="var(--blush)" solid i={5} />
    <Sk pts={rotate(rect(128, 262, 46, 42, 9, 28), -10, 128, 262)} closed seed={9} amp={0.8} fill="var(--butter)" solid i={7} />
    <Sk pts={line([86, 326], [83, 353])} seed={10} i={8} />
    <Sk pts={line([274, 326], [277, 353])} seed={11} i={8} />
    <Sk pts={line([20, 354], [340, 354])} seed={14} c="var(--muted)" w={1.6} i={9} />
  </>,
];

export function Rooms({ t }: { t: Dict }) {
  return (
    <section className="rooms" id="pieces">
      <i className="mark" data-thread="page" style={{ left: "98.5%", top: "24%" }} />
      <i className="mark" data-thread="page" style={{ left: "98.5%", top: "74%" }} />
      <i className="mark" data-thread="page" data-loop style={{ left: "52%", top: "95%" }} />
      <div className="wrap">
        <h2>{t.rooms.h2}</h2>
        <div className="rooms-grid">
          {t.rooms.items.map((it, i) => (
            <DrawOnView key={it.t} className="room">
              <svg viewBox="0 0 360 380" aria-hidden="true">{roomsArt[i]}</svg>
              <h3>{it.t}</h3>
              <p>{it.d}</p>
            </DrawOnView>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Book({ t }: { t: Dict }) {
  const mail = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(t.book.subject)}`;
  return (
    <section className="book" id="rendez-vous">
      <i className="mark" data-thread="page" style={{ left: "20%", top: "30%" }} />
      <i className="mark" data-thread="page" style={{ left: "17%", top: "62%" }} />
      <i className="mark" data-thread="page" style={{ left: "38%", top: "85%" }} />
      <i className="mark" data-thread="page" style={{ left: "63%", top: "83%" }} />
      <div className="wrap book-inner">
        <h2>{t.book.h2}</h2>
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
