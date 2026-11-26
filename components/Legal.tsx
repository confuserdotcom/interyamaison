import { LEGAL_UPDATED, type LegalDocId, legalCopy, legalDocIds, legalDocs } from "@/lib/legal";
import type { Locale } from "@/lib/site";

/** A legal page: plain reading text, with links to the other two. */
export function LegalBody({ id, lang }: { id: LegalDocId; lang: Locale }) {
  const d = legalDocs[lang][id];
  const c = legalCopy[lang];
  return (
    <>
      <header className="pg-head wrap legal-head">
        <div className="pg-head-copy legal-wrap">
          <h1>{d.h1}</h1>
          <p className="lede">{d.lede}</p>
          <p className="legal-updated"><time dateTime={LEGAL_UPDATED}>{c.updated(LEGAL_UPDATED)}</time></p>
        </div>
      </header>
      <section className="pg-block legal-block">
        <div className="wrap legal-wrap">
          {d.sections.map((s) => (
            <section key={s.h} className="legal-section">
              <h2>{s.h}</h2>
              {s.p.map((x) => <p key={x}>{x}</p>)}
            </section>
          ))}
          <nav aria-label={c.nav} className="legal-nav">
            {legalDocIds.map((other) => (
              <a key={other} href={`/${lang}/legal/${other}`} aria-current={other === id ? "page" : undefined}>
                {legalDocs[lang][other].title}
              </a>
            ))}
          </nav>
        </div>
      </section>
    </>
  );
}

/** the three links at the very bottom of every page */
export function LegalLinks({ lang }: { lang: Locale }) {
  return (
    <nav aria-label={legalCopy[lang].nav} className="footer-legal">
      {legalDocIds.map((id) => (
        <a key={id} href={`/${lang}/legal/${id}`}>{legalDocs[lang][id].title}</a>
      ))}
    </nav>
  );
}
