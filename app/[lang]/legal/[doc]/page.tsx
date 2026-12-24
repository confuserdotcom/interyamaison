import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalBody } from "@/components/Legal";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { type LegalDocId, legalDocIds } from "@/lib/legal";
import { seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; doc: string }> };

// an unknown name reaches notFound() below, which answers in the page's language (CON-446)
export const dynamicParams = true;
export const generateStaticParams = () => locales.flatMap((lang) => legalDocIds.map((doc) => ({ lang, doc })));

const known = (lang: string, doc: string) =>
  locales.includes(lang as Locale) && legalDocIds.includes(doc as LegalDocId);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, doc } = await params;
  if (!known(lang, doc)) notFound();
  return seoMeta({ lang: lang as Locale, path: `/legal/${doc}`, ...pageSeo[doc as LegalDocId][lang as Locale] });
}

export default async function Page({ params }: Props) {
  const { lang, doc } = await params;
  if (!known(lang, doc)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const path = `/legal/${doc}`;

  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path={path} />
      <main id="main" className="content-page">
        <LegalBody id={doc as LegalDocId} lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
