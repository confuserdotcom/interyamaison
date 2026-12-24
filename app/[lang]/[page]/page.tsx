import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPage } from "@/components/ContentPages";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { breadcrumbLd, ldJson } from "@/lib/ld";
import { type PageId, pageIds, pages } from "@/lib/pages";
import { seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; page: string }> };

// an unknown name reaches notFound() below, which answers in the page's language (CON-446)
export const dynamicParams = true;
export const generateStaticParams = () => locales.flatMap((lang) => pageIds.map((page) => ({ lang, page })));

const known = (lang: string, page: string) =>
  locales.includes(lang as Locale) && pageIds.includes(page as PageId);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, page } = await params;
  if (!known(lang, page)) notFound();
  return seoMeta({ lang: lang as Locale, path: `/${page}`, ...pageSeo[page as PageId][lang as Locale] });
}

export default async function Page({ params }: Props) {
  const { lang, page } = await params;
  if (!known(lang, page)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  // where the page sits in the site, for search results (CON-445)
  const crumbs = breadcrumbLd([
    { name: "Interya", path: `/${l}` },
    { name: pages[l].pages[page as PageId].title, path: `/${l}/${page}` },
  ]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(crumbs) }} />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path={`/${page}`} />
      <main id="main" className="content-page">
        <ContentPage id={page as PageId} lang={l} />
      </main>
      <Footer lang={l} />
    </>
  );
}
