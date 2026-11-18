import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { JournalIndex } from "@/components/Journal";
import { Footer, Nav } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { journalCopy } from "@/lib/journal";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.map((lang) => ({ lang }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) return {};
  const c = journalCopy[lang as Locale];
  return {
    title: `${c.title} — Interya Maison`,
    description: c.description,
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `/${l}/journal`])) },
  };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} path="/journal" />
      <main id="main" className="content-page"><JournalIndex lang={l} /></main>
      <Footer t={t} lang={l} path="/journal" />
    </>
  );
}
