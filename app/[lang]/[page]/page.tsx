import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPage } from "@/components/ContentPages";
import { Footer, Nav } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { type PageId, pageIds, pages } from "@/lib/pages";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; page: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.flatMap((lang) => pageIds.map((page) => ({ lang, page })));

const known = (lang: string, page: string) =>
  locales.includes(lang as Locale) && pageIds.includes(page as PageId);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, page } = await params;
  if (!known(lang, page)) return {};
  const c = pages[lang as Locale].pages[page as PageId];
  return {
    title: `${c.title} — Interya Maison`,
    description: c.description,
    alternates: { languages: Object.fromEntries(locales.map((l) => [l, `/${l}/${page}`])) },
  };
}

export default async function Page({ params }: Props) {
  const { lang, page } = await params;
  if (!known(lang, page)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} path={`/${page}`} />
      <main id="main" className="content-page">
        <ContentPage id={page as PageId} lang={l} />
      </main>
      <Footer t={t} lang={l} path={`/${page}`} />
    </>
  );
}
