import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPage } from "@/components/ContentPages";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { SmoothScroll } from "@/components/SmoothScroll";
import { type PageId, pageIds, pages } from "@/lib/pages";
import { seoMeta } from "@/lib/seo";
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
  return seoMeta({ lang: lang as Locale, path: `/${page}`, title: `${c.title} — Interya`, description: c.description });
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
      <Header lang={l} path={`/${page}`} />
      <main id="main" className="content-page">
        <ContentPage id={page as PageId} lang={l} />
      </main>
      <Footer lang={l} path={`/${page}`} />
    </>
  );
}
