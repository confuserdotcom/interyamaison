import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JournalIndex } from "@/components/Journal";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { journalCopy } from "@/lib/journal";
import { getArticles } from "@/lib/journalData";
import { seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const revalidate = 3600;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) return {};
  const c = journalCopy[lang as Locale];
  return seoMeta({
    lang: lang as Locale,
    path: "/journal",
    title: `${c.title} — Interya`,
    description: c.description,
    // an index of drafts only stays out of search engines too
    noindex: !(await getArticles()).some((a) => a.reviewed),
  });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path="/journal" />
      <main id="main" className="content-page"><JournalIndex lang={l} articles={await getArticles()} /></main>
      <Footer lang={l} />
    </>
  );
}
