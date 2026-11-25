import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalBody } from "@/components/Legal";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { SmoothScroll } from "@/components/SmoothScroll";
import { type LegalDocId, legalDocIds, legalDocs } from "@/lib/legal";
import { seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; doc: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.flatMap((lang) => legalDocIds.map((doc) => ({ lang, doc })));

const known = (lang: string, doc: string) =>
  locales.includes(lang as Locale) && legalDocIds.includes(doc as LegalDocId);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, doc } = await params;
  if (!known(lang, doc)) return {};
  const d = legalDocs[lang as Locale][doc as LegalDocId];
  return seoMeta({ lang: lang as Locale, path: `/legal/${doc}`, title: `${d.title} — Interya`, description: d.description });
}

export default async function Page({ params }: Props) {
  const { lang, doc } = await params;
  if (!known(lang, doc)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const path = `/legal/${doc}`;

  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path={path} />
      <main id="main" className="content-page">
        <LegalBody id={doc as LegalDocId} lang={l} />
      </main>
      <Footer lang={l} path={path} />
    </>
  );
}
