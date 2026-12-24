import Link from "@/components/site/Link";
import { Wordmark } from "@/components/brand/Wordmark";
import { CartLink } from "@/components/shop/CartLink";
import { FavLink } from "@/components/shop/FavLink";
import { whatsappLink } from "@/lib/business";
import { getBusiness } from "@/lib/businessFacts";
import { category as categoryName } from "@/lib/shop/catalog";
import { shopCopy } from "@/lib/shop/copy";
import { type Locale, dicts } from "@/lib/site";
import { HeaderScroll } from "./HeaderScroll";
import { LangSwitch } from "./LangSwitch";
import { MobileMenu } from "./MobileMenu";

/** The site header: wordmark, five links (wood and mirrors first), language, order. Hides on scroll down, returns on scroll up. */
export async function Header({ lang, path = "", tone = "plain" }: { lang: Locale; path?: string; tone?: "over-photo" | "plain" }) {
  const home = `/${lang}`;
  const c = shopCopy[lang].nav;
  const t = dicts[lang];
  const b = await getBusiness();
  const wa = whatsappLink(b, t.nav.hello);
  const at = `${home}${path}`;
  const current = (href: string) => {
    if (at === href) return true;
    if (href.endsWith("/catalogue")) return (at.startsWith(`${home}/catalogue`) && !/\/(bois|miroirs)$/.test(at)) || at.startsWith(`${home}/produit`);
    if (href.endsWith("/creer")) return at.startsWith(`${home}/creer`) || at.startsWith(`${home}/configurateur`);
    return at.startsWith(`${href}/`);
  };
  const items = [
    { href: `${home}/catalogue/bois`, label: categoryName("bois")!.name[lang] },
    { href: `${home}/catalogue/miroirs`, label: categoryName("miroirs")!.name[lang] },
    { href: `${home}/catalogue`, label: c.shop },
    { href: `${home}/creer`, label: t.nav.design3d },
    { href: `${home}/atelier`, label: c.atelier },
  ].map((i) => ({ ...i, current: current(i.href) }));
  return (
    <header className="site-header" data-site-header data-tone={tone}>
      <div className="wrap site-header-row">
        <Link href={home} className="site-wordmark" aria-label="Interya"><Wordmark /></Link>
        <nav className="site-nav" aria-label={t.nav.main}>
          {items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={i.current ? "page" : undefined}>{i.label}</Link>
          ))}
        </nav>
        <div className="site-header-end">
          <LangSwitch lang={lang} label={t.footer.lang} path={path} />
          <FavLink href={`${home}/favoris`} label={shopCopy[lang].fav.title} />
          <CartLink href={`${home}/panier`} label={c.cart} />
          <MobileMenu items={items} lang={lang} path={path} langLabel={t.footer.lang} openLabel="Menu" whatsapp={wa} />
        </div>
      </div>
      <HeaderScroll />
    </header>
  );
}
