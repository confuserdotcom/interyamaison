import type { ReactNode } from "react";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { getBusiness } from "@/lib/businessFacts";
import { whatsappLink } from "@/lib/business";
import { shopCopy } from "@/lib/shop/copy";
import { type Locale, dicts, locales } from "@/lib/site";
import { Assistant } from "./Assistant";

export const isLocale = (l: string): l is Locale => locales.includes(l as Locale);

/** the frame of every shop page: skip link, header, footer and the advisor */
export async function Shell({ lang, path, children, className = "", advisor = true }: { lang: Locale; path: string; children: ReactNode; className?: string; advisor?: boolean }) {
  const t = dicts[lang];
  const b = await getBusiness();
  const wa = whatsappLink(b, lang === "fr" ? "Bonjour Interya, j’ai une question :" : "Hello Interya, I have a question:");
  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={lang} path={path} />
      <main id="main" className={`shop-main ${className}`}>{children}</main>
      <Footer lang={lang} path={path} />
      {advisor && <Assistant lang={lang} copy={shopCopy[lang].assistant} whatsapp={wa} page={path} />}
    </>
  );
}
