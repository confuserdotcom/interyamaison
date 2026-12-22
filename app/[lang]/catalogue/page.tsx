import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Catalogue } from "@/components/shop/Catalogue";
import { Shell, isLocale } from "@/components/shop/Shell";
import { seoMeta } from "@/lib/seo";
import { pageSeo } from "@/lib/seoCopy";

type Props = { params: Promise<{ lang: string }> };

// built once and refreshed in the background like the product pages; the filters are applied in the browser (CON-356)
export const revalidate = 600;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  return seoMeta({ lang: l, path: "/catalogue", ...pageSeo.catalogue[l] });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <Shell lang={lang} path="/catalogue">
      <Catalogue lang={lang} cat={null} />
    </Shell>
  );
}
