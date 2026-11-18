import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/Journal";
import { Footer, Nav } from "@/components/Sections";
import { SmoothScroll } from "@/components/SmoothScroll";
import { articles } from "@/lib/journal";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => locales.flatMap((lang) => articles.map((a) => ({ lang, slug: a.slug })));

const find = (lang: string, slug: string) =>
  locales.includes(lang as Locale) ? articles.find((a) => a.slug === slug) : undefined;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const a = find(lang, slug);
  if (!a) return {};
  const l = lang as Locale;
  return {
    title: `${a.title[l]} — Interya Maison`,
    description: a.description[l],
    alternates: { languages: Object.fromEntries(locales.map((x) => [x, `/${x}/journal/${slug}`])) },
    // kept out of search engines until the atelier has read it
    robots: a.reviewed ? undefined : { index: false, follow: true },
  };
}

export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  const a = find(lang, slug);
  if (!a) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const path = `/journal/${slug}`;
  return (
    <>
      <SmoothScroll />
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} path={path} />
      <main id="main" className="content-page"><ArticleBody a={a} lang={l} /></main>
      <Footer t={t} lang={l} path={path} />
    </>
  );
}
