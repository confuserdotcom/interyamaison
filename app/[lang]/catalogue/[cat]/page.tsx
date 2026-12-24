import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Catalogue } from "@/components/shop/Catalogue";
import { isLocale } from "@/components/shop/Shell";
import { CATEGORIES, type CategoryId, category } from "@/lib/shop/catalog";
import { seoMeta } from "@/lib/seo";
import { categoryMeta } from "@/lib/seoCopy";

type Props = { params: Promise<{ lang: string; cat: string }> };

export const generateStaticParams = () => CATEGORIES.map((c) => ({ cat: c.id }));

// built once and refreshed in the background like the product pages; the filters are applied in the browser (CON-356)
export const revalidate = 600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, cat } = await params;
  if (!isLocale(lang)) notFound();
  const l = lang;
  const c = category(cat);
  if (!c) notFound();
  return seoMeta({ lang: l, path: `/catalogue/${c.id}`, ...categoryMeta(c.id, l) });
}

export default async function Page({ params }: Props) {
  const { lang, cat } = await params;
  if (!isLocale(lang) || !category(cat)) notFound();
  return <Catalogue lang={lang} cat={cat as CategoryId} />;
}
