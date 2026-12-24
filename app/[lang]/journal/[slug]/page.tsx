import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/Journal";
import { Footer } from "@/components/site/Footer";
import { Header } from "@/components/site/Header";
import { getArticle, getArticles } from "@/lib/journalData";
import { roomSharePhoto, seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string; slug: string }> };

// articles written in the admin after the build are made on their first visit
export const dynamicParams = true;
export const revalidate = 3600;
export async function generateStaticParams() {
  const all = await getArticles();
  return locales.flatMap((lang) => all.map((a) => ({ lang, slug: a.slug })));
}

const find = async (lang: string, slug: string) =>
  locales.includes(lang as Locale) ? getArticle(slug) : null;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const a = await find(lang, slug);
  if (!a) notFound();
  const l = lang as Locale;
  return seoMeta({
    lang: l,
    path: `/journal/${slug}`,
    title: `${a.title[l]} — Interya`,
    description: a.description[l],
    photo: a.room ? roomSharePhoto(a.room) : undefined,
    type: "article",
    // kept out of search engines until the atelier has read it
    noindex: !a.reviewed,
  });
}

export default async function Page({ params }: Props) {
  const { lang, slug } = await params;
  const a = await find(lang, slug);
  if (!a) notFound();
  const l = lang as Locale;
  const t = dicts[l];
  const path = `/journal/${slug}`;
  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Header lang={l} path={path} />
      <main id="main" className="content-page"><ArticleBody a={a} lang={l} /></main>
      <Footer lang={l} />
    </>
  );
}
