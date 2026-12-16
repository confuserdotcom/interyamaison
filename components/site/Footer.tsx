import Link from "next/link";
import { LegalLinks } from "@/components/Legal";
import { whatsappLink, mailto } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { galleryCopy } from "@/lib/gallery/words";
import { journalCopy } from "@/lib/journal";
import { pages } from "@/lib/pages";
import { CATEGORIES } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { type Locale, dicts } from "@/lib/site";
import { Btn } from "./Btn";

/** The closing: one line to start a conversation, four columns, one credit line. */
export async function Footer({ lang }: { lang: Locale }) {
  const b = await getBusiness();
  const p = pages[lang];
  const c = shopCopy[lang].nav;
  const t = dicts[lang];
  const home = `/${lang}`;
  const wa = whatsappLink(b, t.nav.hello);
  const social = ([["Instagram", b.instagram], ["Facebook", b.facebook], ["TikTok", b.tiktok]] as const).filter(([, h]) => h);
  return (
    <footer className="site-footer">
      <div className="marquee footer-marquee" aria-hidden="true">
        {[0, 1].map((k) => (
          <div key={k} className="marquee-track">
            {t.footer.marquee.flatMap((w) => [<span key={w}>{w}</span>, <span key={w + "·"}>·</span>])}
          </div>
        ))}
      </div>
      <div className="wrap">
        <div className="site-footer-lead">
          <h2 className="h2">{t.footer.talk}</h2>
          <div className="site-footer-cta">
            {wa && <Btn href={wa} variant="primary" target="_blank">WhatsApp</Btn>}
            <Btn href={`${home}/contact`} variant="secondary">{t.footer.write}</Btn>
          </div>
        </div>
        <div className="site-footer-cols">
          <nav aria-label={t.footer.shop}>
            <p className="tag">{t.footer.shop}</p>
            <Link href={`${home}/catalogue`}>{c.shop}</Link>
            {CATEGORIES.map((cat) => (
              <Link key={cat.id} href={`${home}/catalogue/${cat.id}`}>{cat.name[lang]}</Link>
            ))}
          </nav>
          <nav aria-label="Atelier">
            <p className="tag">Atelier</p>
            <Link href={`${home}/atelier`}>{c.atelier}</Link>
            <Link href={`${home}/creer`}>{t.nav.design3d}</Link>
            <Link href={`${home}/photo`}>{c.photo}</Link>
            <Link href={`${home}/conseil`}>{c.guide}</Link>
            <Link href={`${home}/realisations`}>{galleryCopy[lang].nav}</Link>
            <Link href={`${home}/journal`}>{journalCopy[lang].title}</Link>
          </nav>
          <nav aria-label={t.footer.help}>
            <p className="tag">{t.footer.help}</p>
            {(["livraison", "faq", "professionnels", "showroom", "entretien"] as const).map((id) => (
              <Link key={id} href={`${home}/${id}`}>{p.pages[id].title}</Link>
            ))}
            <Link href={`${home}/contact`}>{p.pages.contact.title}</Link>
            {b.phones.map((n) => (
              <a key={n} href={`tel:${n.replace(/[^+\d]/g, "")}`}>{n}</a>
            ))}
            <a href={mailto(b, t.book.subject)}>{b.email}</a>
            {social.map(([name, href]) => <a key={name} href={href!} rel="noopener" target="_blank">{name}</a>)}
          </nav>
          <div className="site-footer-legal">
            <p className="tag">{t.footer.legal}</p>
            <LegalLinks lang={lang} />
          </div>
        </div>
        <p className="site-footer-credit">© 2026 Interya · {t.footer.place}. {t.footer.rights} {t.footer.photos}</p>
      </div>
    </footer>
  );
}
