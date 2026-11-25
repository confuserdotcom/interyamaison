import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell, isLocale } from "@/components/shop/Shell";
import { Studio } from "@/components/studio/Studio";
import { getBusiness } from "@/lib/businessFacts";
import { getShopSettings } from "@/lib/shop/data";
import { seoMeta } from "@/lib/seo";
import { dicts } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = isLocale(lang) ? lang : "fr";
  const t = dicts[l];
  return seoMeta({ lang: l, path: "/configurateur", title: t.studio.title, description: t.studio.description });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [s, b] = await Promise.all([getShopSettings(), getBusiness()]);
  return (
    <Shell lang={lang} path="/configurateur" className="studio-page" advisor={false}>
      <Studio lang={lang} rates={s.rates} depositPct={s.depositPct} whatsapp={b.whatsapp} />
    </Shell>
  );
}
