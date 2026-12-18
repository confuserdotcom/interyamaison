import { ldJson } from "@/lib/ld";
import type { QA } from "@/lib/seoCopy";

/**
 * A short "about" text and its questions, with the FAQPage data search engines and answer
 * engines read (CON-283). Same look as the FAQ page: one <details> per question, so the
 * answers are in the page for crawlers and one tap away for people.
 */
export function FaqBlock({ heading, about, faq, label }: { heading: string; about: string[]; faq: QA[]; label: string }) {
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((it) => ({ "@type": "Question", name: it.q, acceptedAnswer: { "@type": "Answer", text: it.a } })),
  };
  return (
    <section className="wrap seo-about" aria-label={label} data-seo-about>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <div className="seo-about-text">
        <h2 className="faq-h">{heading}</h2>
        {about.map((p) => <p key={p}>{p}</p>)}
      </div>
      <div className="faq-group">
        {faq.map((it) => (
          <details key={it.q} className="faq-item">
            <summary>{it.q}</summary>
            <p>{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
