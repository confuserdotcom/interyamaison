import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";

/**
 * A tracking or payment link that opens nothing, often cut short when it was copied. Without a client
 * behind it the language is unknown, so it says both, and the way out is the atelier (CON-446).
 */
export async function PrivateLinkNotFound() {
  const b = await getBusiness();
  const wa = whatsappLink(b, "Bonjour, mon lien Interya ne s'ouvre pas.");
  return (
    <main id="main" className="lost" data-not-found="link">
      <section className="lost-card" aria-labelledby="h-lost">
        <p className="brand">{b.name}</p>
        <h1 id="h-lost">Ce lien ne s&apos;ouvre pas.</h1>
        <p>Il est peut-être incomplet. Ouvrez-le depuis le message reçu, ou demandez-en un nouveau à l&apos;atelier.</p>
        <p lang="en">This link does not open. It may be incomplete: open it from the message you received, or ask the workshop for a new one.</p>
        {wa && <a className="btn" href={wa}>Écrire sur WhatsApp</a>}
        {/* a plain link: the site has another root layout, so it is a full page load anyway */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a className="btn btn-line" href="/fr">Aller sur le site</a>
      </section>
    </main>
  );
}
