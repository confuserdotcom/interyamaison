import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { advisorOn } from "@/lib/ai/claude";
import { getBusiness } from "@/lib/businessFacts";
import { whatsappLink } from "@/lib/business";
import { shopCopy } from "@/lib/shop/copy";
import { getPromotions } from "@/lib/shop/data";
import { type Locale, dicts, locales } from "@/lib/site";
import { Assistant } from "./Assistant";
import { DealProvider, PromoBanner } from "./Deal";

// the moment this page is built (server only, once per render): the browser compares it with its
// own clock to know whether a promotion started or ended since (CON-81)
const builtAt = () => Date.now();

export const isLocale = (l: string): l is Locale => locales.includes(l as Locale);

/** the frame of every shop page: skip link, promotion banner, header, footer and the advisor; every price inside sees the promotions (CON-81) */
export async function Shell({ lang, path, children, className = "", advisor = true }: { lang: Locale; path: string; children: ReactNode; className?: string; advisor?: boolean }) {
  const t = dicts[lang];
  const b = await getBusiness();
  const promotions = await getPromotions();
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour Interya, j’ai une question :" : "Hello Interya, I have a question:");
  return (
    <DealProvider promotions={promotions} at={builtAt()}>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <PromoBanner lang={lang} />
      <Header lang={lang} path={path} />
      <main id="main" className={`shop-main ${className}`}>{children}</main>
      <Footer lang={lang} />
      {/* no key, no button: an advisor that only answers "unavailable" is worse than none (CON-326) */}
      {advisor && advisorOn() && <Assistant lang={lang} copy={shopCopy[lang].assistant} whatsapp={wa} page={path} />}
    </DealProvider>
  );
}
