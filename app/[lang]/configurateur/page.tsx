import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Footer, Nav } from "@/components/Sections";
import { Studio } from "@/components/studio/Studio";
import { seoMeta } from "@/lib/seo";
import { type Locale, dicts, locales } from "@/lib/site";
import { getBusiness } from "@/lib/businessFacts";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const l = (locales.includes(lang as Locale) ? lang : "fr") as Locale;
  const t = dicts[l];
  return seoMeta({ lang: l, path: "/configurateur", title: t.studio.title, description: t.studio.description });
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  const b = await getBusiness();
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} path="/configurateur" />
      <main id="main" className="studio-page">
        <Studio lang={l} whatsapp={b.whatsapp} />
      </main>
      <Footer t={t} lang={l} path="/configurateur" />
    </>
  );
}
