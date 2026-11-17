import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Footer, Nav } from "@/components/Sections";
import { Studio } from "@/components/studio/Studio";
import { type Locale, dicts, locales } from "@/lib/site";

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  const t = dicts[(locales.includes(lang as Locale) ? lang : "fr") as Locale];
  return {
    title: t.studio.title,
    description: t.studio.description,
    alternates: { languages: { fr: "/fr/configurateur", en: "/en/configurateur" } },
  };
}

export default async function Page({ params }: Props) {
  const { lang } = await params;
  if (!locales.includes(lang as Locale)) notFound();
  const l = lang as Locale;
  const t = dicts[l];

  return (
    <>
      <a className="skip" href="#main">{t.nav.skip}</a>
      <Nav t={t} lang={l} path="/configurateur" />
      <main id="main" className="studio-page">
        {/* the configuration is read from the link, which only the browser knows */}
        <Suspense fallback={<div className="studio" />}>
          <Studio lang={l} />
        </Suspense>
      </main>
      <Footer t={t} lang={l} path="/configurateur" />
    </>
  );
}
