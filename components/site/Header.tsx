import Link from "next/link";
import { Wordmark } from "@/components/brand/Wordmark";
import { CartLink } from "@/components/shop/CartLink";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { shopCopy } from "@/lib/shop/copy";
import { type Locale, dicts } from "@/lib/site";
import { HeaderScroll } from "./HeaderScroll";
import { LangSwitch } from "./LangSwitch";
import { MobileMenu } from "./MobileMenu";

/** The site header: wordmark, four links, language, order. Hides on scroll down, returns on scroll up. */
export async function Header({ lang, path = "", tone = "plain" }: { lang: Locale; path?: string; tone?: "over-photo" | "plain" }) {
  const home = `/${lang}`;
  const c = shopCopy[lang].nav;
  const t = dicts[lang];
  const b = await getBusiness();
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour Interya !" : "Hello Interya!");
  const at = `${home}${path}`;
  const current = (href: string) => {
    if (at === href) return true;
    if (href.endsWith("/catalogue")) return at.startsWith(`${home}/catalogue`) || at.startsWith(`${home}/produit`);
    if (href.endsWith("/creer")) return at.startsWith(`${home}/creer`) || at.startsWith(`${home}/configurateur`);
    return at.startsWith(`${href}/`);
  };
  const items = [
    { href: `${home}/catalogue`, label: c.shop },
    { href: `${home}/creer`, label: lang === "fr" ? "Créer en 3D" : "Design in 3D" },
    { href: `${home}/photo`, label: c.photo },
    { href: `${home}/atelier`, label: c.atelier },
  ].map((i) => ({ ...i, current: current(i.href) }));
  return (
    <header className="site-header" data-site-header data-tone={tone}>
      <div className="wrap site-header-row">
        <Link href={home} className="site-wordmark" aria-label="Interya"><Wordmark /></Link>
        <nav className="site-nav" aria-label={lang === "fr" ? "Principal" : "Main"}>
          {items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={i.current ? "page" : undefined}>{i.label}</Link>
          ))}
        </nav>
        <div className="site-header-end">
          <LangSwitch lang={lang} label={t.footer.lang} path={path} />
          <CartLink href={`${home}/panier`} label={c.cart} />
          <MobileMenu items={items} lang={lang} path={path} langLabel={t.footer.lang} openLabel="Menu" closeLabel={lang === "fr" ? "Fermer" : "Close"} whatsapp={wa} />
        </div>
      </div>
      <HeaderScroll />
    </header>
  );
}
